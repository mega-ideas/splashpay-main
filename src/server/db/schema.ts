// Spec section 4, plus the columns the splash_pay program needs (D43):
// orders.order_seq (the ledger bit), intent expiry, and shops.shop_id_hex /
// next_order_seq. Money is integers: sen as integer, base units as bigint.

import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const id = () => text("id").primaryKey();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: id(),
    privyId: text("privy_id").notNull(),
    handle: text("handle"),
    /** Name shown on Me and to people you pay, chosen by the user ("Sky"). */
    displayName: text("display_name"),
    walletAddress: text("wallet_address"),
    displayMode: text("display_mode", { enum: ["simple", "crypto"] }).notNull().default("simple"),
    kycLevel: text("kyc_level", { enum: ["none", "verified", "enhanced"] }).notNull().default("none"),
    partnerCustomerRef: text("partner_customer_ref"),
    signinMethodsCount: integer("signin_methods_count").notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("users_privy_id").on(t.privyId),
    uniqueIndex("users_handle").on(t.handle),
    index("users_wallet").on(t.walletAddress),
  ],
);

export const linkedWallets = pgTable(
  "linked_wallets",
  {
    id: id(),
    userId: text("user_id").notNull(),
    address: text("address").notNull(),
    kind: text("kind", { enum: ["phantom", "metamask", "binance_web3", "exchange_declared"] }).notNull(),
    proofSig: text("proof_sig"),
    linkedAt: createdAt(),
  },
  // A wallet that signs can belong to one Splash account only (D19).
  (t) => [uniqueIndex("linked_wallets_address").on(t.address), index("linked_wallets_user").on(t.userId)],
);

/**
 * One-time code that ties a "link your wallet" page opened inside Phantom's
 * own browser (where the user isn't signed in to Splash) to the Splash
 * account that asked for it. The code is the nonce in the signed message.
 */
export const linkRequests = pgTable(
  "link_requests",
  {
    id: id(),
    userId: text("user_id").notNull(),
    /** The Splash account (embedded wallet address) named in the message. */
    account: text("account").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    linkedAddress: text("linked_address"),
    createdAt: createdAt(),
  },
  (t) => [index("link_requests_user").on(t.userId)],
);

export const shops = pgTable(
  "shops",
  {
    id: id(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    category: text("category").notNull().default("cafe"),
    ownerUserId: text("owner_user_id"),
    walletAddress: text("wallet_address").notNull(),
    acceptedMints: text("accepted_mints").array().notNull().default(sql`'{}'::text[]`),
    city: text("city"),
    ssmNo: text("ssm_no"),
    status: text("status", { enum: ["pending", "approved", "live", "rejected"] }).notNull().default("pending"),
    approvedBy: text("approved_by"),
    /** Why an admin turned the application down; shown to the owner. */
    rejectReason: text("reject_reason"),
    rejectedAt: timestamp("rejected_at", { withTimezone: true }),
    isDemo: boolean("is_demo").notNull().default(false),
    /** On-chain shop PDA, once registered with `register_shop`. */
    onchainShop: text("onchain_shop"),
    /** Next order_seq to hand out; the ledger bit for that order. */
    nextOrderSeq: integer("next_order_seq").notNull().default(0),
  },
  (t) => [uniqueIndex("shops_slug").on(t.slug)],
);

export const menuItems = pgTable("menu_items", {
  id: id(),
  shopId: text("shop_id").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  priceMyrSen: integer("price_myr_sen").notNull(),
  icon: text("icon").notNull().default("coffee"),
  /** Menu section ("Drinks", "Toast"); empty = no section. */
  category: text("category").notNull().default(""),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

export const orders = pgTable(
  "orders",
  {
    id: id(),
    shopId: text("shop_id").notNull(),
    table: text("table_no").notNull(),
    itemsJson: jsonb("items_json").notNull(),
    totalMyrSen: integer("total_myr_sen").notNull(),
    orderSeq: integer("order_seq").notNull(),
    payMint: text("pay_mint"),
    payAmountBase: bigint("pay_amount_base", { mode: "bigint" }),
    /** RM per 1 pay token at quote time, in millionths (4.19 = 4_190_000). */
    payRateMicro: bigint("pay_rate_micro", { mode: "bigint" }),
    settleMint: text("settle_mint").notNull(),
    settleAmountBase: bigint("settle_amount_base", { mode: "bigint" }).notNull(),
    payer: text("payer"),
    /** Kept from the Solana Pay design: the intent's shop+seq is the reference now. */
    referencePubkey: text("reference_pubkey").notNull(),
    memo: text("memo").notNull(),
    status: text("status", { enum: ["created", "pending", "paid", "expired"] }).notNull().default("created"),
    intentExpiresAt: timestamp("intent_expires_at", { withTimezone: true }),
    /** Set only once the transaction is proven to pay this order (unique). */
    txSig: text("tx_sig"),
    /** The signature the payer's app reported, not yet proven. Never unique: anyone could post any signature. */
    pendingSig: text("pending_sig"),
    createdAt: createdAt(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    /** The café marked it served. Status stays "paid". */
    servedAt: timestamp("served_at", { withTimezone: true }),
    /**
     * One share of a split table bill (D53), or null for an ordinary order.
     *
     * A share is an ordinary order in every other way: it has its own
     * order_seq, its own reference and its own bit in the shop's on-chain
     * ledger, so the program settles it exactly once without knowing that a
     * split exists. These three columns only say which bill a share came
     * from and where it sat in it, which is what the café's order card and
     * the table's own screen read to count "2 of 4 paid". There is no parent
     * row: a stored total would be a second copy of the shares to get out of
     * step with.
     */
    splitGroupId: text("split_group_id"),
    splitIndex: integer("split_index"),
    splitWays: integer("split_ways"),
  },
  (t) => [
    uniqueIndex("orders_reference").on(t.referencePubkey),
    uniqueIndex("orders_shop_seq").on(t.shopId, t.orderSeq),
    uniqueIndex("orders_tx_sig").on(t.txSig),
    index("orders_shop_created").on(t.shopId, t.createdAt),
    // The shares of one bill are always read together.
    index("orders_split_group").on(t.splitGroupId),
    // Two shares can never claim the same seat at the same table.
    uniqueIndex("orders_split_seat").on(t.splitGroupId, t.splitIndex),
  ],
);

export const deposits = pgTable(
  "deposits",
  {
    id: id(),
    userId: text("user_id").notNull(),
    txSig: text("tx_sig").notNull(),
    mint: text("mint").notNull(),
    amountBase: bigint("amount_base", { mode: "bigint" }).notNull(),
    sourceAddress: text("source_address"),
    sourceKind: text("source_kind"),
    screeningStatus: text("screening_status", { enum: ["checking", "clear", "flagged", "error"] })
      .notNull()
      .default("checking"),
    screenedAt: timestamp("screened_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  // Per user: one transaction can pay several Splashz wallets, and each must be recorded and screened.
  (t) => [uniqueIndex("deposits_user_tx_sig").on(t.userId, t.txSig, t.mint), index("deposits_user").on(t.userId, t.createdAt)],
);

/**
 * Daily-limit holds: an amount set aside for a payment that's been built but
 * not yet confirmed, so parallel builds can't each pass the limit. Café
 * orders hold under their order id until paid; sends and cash-outs until
 * recorded; Earn deposits are kept for the day once recorded.
 */
export const spendHolds = pgTable(
  "spend_holds",
  {
    id: id(),
    wallet: text("wallet").notNull(),
    kind: text("kind", { enum: ["order", "send", "cashout", "earn"] }).notNull(),
    amountSen: bigint("amount_sen", { mode: "bigint" }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Set when a confirmed Earn deposit keeps its hold for the rest of the day. */
    txSig: text("tx_sig"),
    createdAt: createdAt(),
  },
  (t) => [index("spend_holds_wallet").on(t.wallet, t.expiresAt), uniqueIndex("spend_holds_tx_sig").on(t.txSig)],
);

export const transfers = pgTable("transfers", {
  id: id(),
  fromUser: text("from_user").notNull(),
  toUser: text("to_user").notNull(),
  mint: text("mint").notNull(),
  amountBase: bigint("amount_base", { mode: "bigint" }).notNull(),
  txSig: text("tx_sig"),
  /** Where the send started: the Send screen, a Zeke draft, or a cash out. */
  via: text("via", { enum: ["send", "zeke", "cashout"] }).notNull().default("send"),
  /** RM value at the time, in sen, for the receipt. */
  myrSen: integer("myr_sen"),
  createdAt: createdAt(),
});

export const exchangeAccts = pgTable(
  "exchange_accts",
  {
    id: id(),
    userId: text("user_id").notNull(),
    exchange: text("exchange", { enum: ["hata", "blox"] }).notNull(),
    address: text("address").notNull(),
    memo: text("memo"),
    acceptedMints: text("accepted_mints").array().notNull().default(sql`'{}'::text[]`),
    firstSendDone: boolean("first_send_done").notNull().default(false),
    createdAt: createdAt(),
  },
  // One saved address per user and exchange: cash-out reads exactly one.
  (t) => [uniqueIndex("exchange_accts_user_exchange").on(t.userId, t.exchange)],
);

export const zekeDrafts = pgTable("zeke_drafts", {
  id: id(),
  userId: text("user_id").notNull(),
  intentJson: jsonb("intent_json").notNull(),
  status: text("status", { enum: ["draft", "approved", "rejected", "expired"] }).notNull().default("draft"),
  /** Set once the user signed and sent it, so it can never be paid twice. */
  txSig: text("tx_sig"),
  createdAt: createdAt(),
});

/**
 * The Zeke chat, so it survives a reload. Text only: Zeke never stores the
 * photo or the recording, just what the user typed or what was transcribed.
 */
export const zekeMessages = pgTable(
  "zeke_messages",
  {
    id: id(),
    userId: text("user_id").notNull(),
    role: text("role", { enum: ["user", "zeke"] }).notNull(),
    kind: text("kind", { enum: ["text", "draft", "result", "error"] }).notNull().default("text"),
    text: text("text").notNull().default(""),
    draftId: text("draft_id"),
    lang: text("lang", { enum: ["en", "ms", "id"] }).notNull().default("en"),
    createdAt: createdAt(),
  },
  (t) => [index("zeke_messages_user").on(t.userId, t.createdAt)],
);

// Recipients the user saved on purpose (spec 5.4). The wallet address is
// pinned at save time, so a handle that later points elsewhere is caught.
export const savedContacts = pgTable(
  "saved_contacts",
  {
    id: id(),
    userId: text("user_id").notNull(),
    handle: text("handle").notNull(),
    address: text("address").notNull(),
    /** The user's own name for them ("Mak"); private to the user. */
    nickname: text("nickname"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("saved_contacts_user_address").on(t.userId, t.address)],
);

// Per-user look and the card design (D56-D58). Device-local copies live in
// localStorage; this row follows the user to a new phone. Nothing here is money.
export const userPrefs = pgTable("user_prefs", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id),
  theme: text("theme", { enum: ["clean", "lime", "midnight", "coral", "blueprint", "jade", "afterhours", "playground"] }).notNull().default("clean"),
  appearance: text("appearance", { enum: ["system", "light", "dark"] }).notNull().default("system"),
  floatingZeke: boolean("floating_zeke").notNull().default(false),
  cardColor: text("card_color", { enum: ["clean", "electric", "lime", "midnight", "coral"] }),
  cardNftAssetId: text("card_nft_asset_id"),
  cardNftImageUrl: text("card_nft_image_url"),
  cardNftCheckedAt: timestamp("card_nft_checked_at", { withTimezone: true }),
  cardWaitlistAt: timestamp("card_waitlist_at", { withTimezone: true }),
  /**
   * What money the app shows amounts in (Part 1, 16 Dec 2026). Null means the
   * user has never chosen, so the browser's own locale decides - which is why
   * this is nullable rather than defaulted to a currency here. The ledger is
   * unaffected: every stored amount stays sen.
   */
  displayCurrency: text("display_currency"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Savings goals (a name and a target over the Earn position the user already
// has). No money is held here and none is moved: the balance stays in Jupiter
// Lend in the user's own wallet, and a goal is a label on it plus a number to
// aim at. Targets are sen, as integers, like every other amount in this file.
export const savingsGoals = pgTable(
  "savings_goals",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    name: text("name").notNull(),
    targetSen: bigint("target_sen", { mode: "bigint" }).notNull(),
    /** Set the first time the Earn balance covers the target; never unset. */
    reachedAt: timestamp("reached_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("savings_goals_user").on(t.userId)],
);

export type Shop = typeof shops.$inferSelect;
export type MenuItem = typeof menuItems.$inferSelect;
export type Order = typeof orders.$inferSelect;

/**
 * The demo trading account (16 Dec 2026).
 *
 * Splashz is not a broker. This is a practice account: real CoinGecko prices,
 * real arithmetic, and money that does not exist. Nothing here touches a
 * wallet, a chain or a real order book, and every screen that shows it says
 * so. It lives behind DEMO_TRADING_ENABLED, and when a real exchange is
 * configured the live path takes over and this stays a practice ground.
 *
 * Cash is sen, like every other amount in this file. Units of a coin are a
 * 1e8 fixed-point integer, because a holding of 0.00000001 BTC is a real
 * number a float would round away.
 */
export const demoAccounts = pgTable("demo_accounts", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id),
  /** Practice cash left, in sen. Never real money. */
  cashSen: bigint("cash_sen", { mode: "bigint" }).notNull(),
  createdAt: createdAt(),
});

export const demoPositions = pgTable(
  "demo_positions",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    /** CoinGecko's id, so the position can be repriced later. */
    coinId: text("coin_id").notNull(),
    symbol: text("symbol").notNull(),
    /** Units held, 1e8 fixed point. */
    units: bigint("units", { mode: "bigint" }).notNull(),
    /** What those units cost in sen, for the gain-or-loss line. */
    costSen: bigint("cost_sen", { mode: "bigint" }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("demo_positions_user_coin").on(t.userId, t.coinId)],
);
