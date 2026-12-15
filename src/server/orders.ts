import "server-only";
import { SPLASH_FEE_BPS } from "@/lib/shops";
import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { address, getBase58Decoder, type Address } from "@solana/kit";
import { getDb } from "@/server/db";
import { menuItems, orders, shops, type Order, type Shop } from "@/server/db/schema";
import { checkoutQuote, heldTokenQuote, routeAgrees, PayTokenUnavailableError, type CheckoutQuote } from "@/server/quote";
import { quoteExactOut, swapInstructions } from "@/server/jupiter";
import { buildCheckoutTransaction, type BuiltTransaction } from "@/server/checkout-tx";
import { TxTooLargeError } from "@/server/tx";
import { signIntent } from "@/server/intent-signer";
import { withRpc } from "@/server/solana";
import { publicConfig } from "@/lib/config";
import { priceCart, transition, ledgerDecision, CartError, type CartLine, type OrderStatus } from "@/lib/orders/state";
import { verifyPayment, VERIFY_MESSAGES, type ObservedTransaction } from "@/lib/orders/verify";
import { PAY_SYMBOLS, payerSpent, shopListingCheck, type PaySymbol } from "@/lib/orders/pay";
import { shareLabel, splitProgress, splitSen, SplitError } from "@/lib/orders/split";
import type { Verdict } from "@/server/token-check";
import { heldTokensOf, type HeldToken } from "@/server/held-tokens";
import { decodeShopAccount } from "@/lib/solana/shop-admin";
import { settlementToken, tokenByMint, tokensFor, TOKEN_PROGRAM } from "@/lib/solana/tokens";
import { PriceUnavailableError } from "@/server/coingecko";
import {
  associatedTokenAddress,
  ed25519Instruction,
  encodeIntent,
  OPEN_PAYER,
  ledgerIsPaid,
  ledgerPda,
  ledgerPage,
  MAX_INTENT_TTL_SECS,
  payInstruction,
  shopIdFromSlug,
  shopPda,
} from "@/lib/solana/splash-pay";
import { emitOrderEvent } from "@/server/feed";
import { assertSpendable } from "@/server/deposits";
import { releaseHold, reserveDailyCap } from "@/server/spend";

export class CheckoutError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

/**
 * How long a signed order can be paid. Short, because the order's amount is
 * held against the payer's daily limit until it's paid or this runs out.
 */
const INTENT_TTL_SECS = 300;
const SWAP_SLIPPAGE_BPS = 100;
/** Jupiter route widths to try, widest first, until the payment fits in one transaction. */
const SWAP_MAX_ACCOUNTS = [40, 30, 22] as const;
/** Per-order ceiling during judging (spec 7: mainnet spending cap). */
export const MAX_ORDER_SEN = 20_000;

export async function getShopBySlug(slug: string): Promise<{ shop: Shop; menu: (typeof menuItems.$inferSelect)[] } | null> {
  const db = await getDb();
  const [shop] = await db.select().from(shops).where(eq(shops.slug, slug));
  if (!shop) return null;
  const menu = await db.select().from(menuItems).where(eq(menuItems.shopId, shop.id)).orderBy(menuItems.sort);
  return { shop, menu };
}

function programId(): Address {
  if (!publicConfig.programId) throw new CheckoutError("Payments aren't switched on here yet (NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID).", 503);
  return address(publicConfig.programId);
}

export interface ShopWalletCheck {
  ok: boolean;
  /** The shop's own wallet on file, where the payment goes. */
  wallet: string;
  detail: string;
}

/** Compare the wallet on file with the shop's on-chain Splash Menus listing. */
export async function checkShopWallet(shop: Shop): Promise<ShopWalletCheck> {
  const wallet = shop.walletAddress;
  if (!publicConfig.programId) return { ok: false, wallet, detail: "Payments aren't switched on here yet" };
  try {
    const settle = settlementToken(publicConfig.cluster);
    const [pda, ata] = await Promise.all([
      shopPda(address(publicConfig.programId), shopIdFromSlug(shop.slug)),
      associatedTokenAddress(address(wallet), address(settle.mint), address(settle.tokenProgram)),
    ]);
    const res = await withRpc((rpc) => rpc.getMultipleAccounts([pda, ata], { encoding: "base64", commitment: "confirmed" }).send());
    const [shopAcct, ataAcct] = res.value;
    const onchain = shopAcct ? decodeShopAccount(Uint8Array.from(Buffer.from(shopAcct.data[0], "base64"))) : null;
    return { wallet, ...shopListingCheck(onchain, wallet, Boolean(ataAcct)) };
  } catch {
    return { ok: false, wallet, detail: "Couldn't check the shop's wallet on Solana. Try again in a minute." };
  }
}

/** Load a live shop and price a cart from its own menu. */
async function loadCart(shopSlug: string, items: CartLine[], payer?: string) {
  const found = await getShopBySlug(shopSlug);
  if (!found) throw new CheckoutError("We couldn't find that shop.", 404);
  const { shop, menu } = found;
  if (shop.status !== "live" || !shop.walletAddress) throw new CheckoutError("This shop isn't taking payments yet.", 409);
  if (payer && shop.walletAddress === payer) throw new CheckoutError("You can't pay your own shop.");
  let priced;
  try {
    priced = priceCart(items, menu);
  } catch (e) {
    if (e instanceof CartError) throw new CheckoutError(e.message);
    throw e;
  }
  if (priced.totalSen > MAX_ORDER_SEN) throw new CheckoutError("Orders are capped at RM 200 for now.");
  return { shop, priced };
}

async function quoteFor(totalSen: number, payWith: PaySymbol): Promise<CheckoutQuote> {
  try {
    return await checkoutQuote(totalSen, payWith);
  } catch (e) {
    if (e instanceof PayTokenUnavailableError) throw new CheckoutError(e.message);
    throw e;
  }
}

/**
 * Turn whatever the client picked into a quote, re-deciding everything here.
 *
 * The client sends a mint. That is a request, not a permission: this checks
 * on the server that the wallet really holds the token and that the checks
 * allow spending it, because the browser's copy of either can be edited by
 * whoever is holding the phone. The settlement tokens keep their own path
 * untouched, so the café flow runs exactly the code it ran before.
 */
async function quoteForMint(totalSen: number, payer: string, mint: string | undefined): Promise<CheckoutQuote> {
  const cluster = publicConfig.cluster;
  // A symbol is accepted too: an option that never got a mint to show falls
  // back to its symbol, and the app should not 400 on a button it drew.
  if (mint === "USDC" || mint === "MYRC") return quoteFor(totalSen, mint);
  const known = mint ? tokensFor(cluster).find((t) => t.mint === mint) : undefined;
  if (!mint || known) return quoteFor(totalSen, (known?.symbol ?? "USDC") as PaySymbol);

  const held = (await heldTokensOf(payer)).find((h) => h.mint === mint);
  if (!held) throw new CheckoutError("You don't hold that token.");
  if (held.verdict === "cant-use") throw new CheckoutError(held.headline ?? "The checks say you can't use this token.");
  if (held.verdict !== "careful" && held.verdict !== "looks-ok") throw new CheckoutError("We couldn't check that token, so it can't be used to pay.");
  return heldTokenQuote(totalSen, {
    mint: held.mint,
    symbol: held.symbol,
    decimals: held.decimals,
    priceUsd: held.priceUsd,
    tokenProgram: held.tokenProgram,
  });
}

export interface PayOption {
  symbol: string;
  /** The mint, which is what identifies an option now that any token can pay. */
  mint: string | null;
  available: boolean;
  /** Why it can't be used (not on this network, prices down, checks say no). */
  reason: string | null;
  quote: CheckoutQuote | null;
  /**
   * The checks for a token the app doesn't settle in. Null for USDC and
   * MYRC, which are the app's own tokens and carry no verdict here.
   */
  check: { verdict: Verdict; headline: string | null } | null;
}

export interface PayReview {
  shop: { slug: string; name: string; isDemo: boolean; table: string };
  lines: ReturnType<typeof priceCart>["lines"];
  totalSen: number;
  options: PayOption[];
  shopWallet: ShopWalletCheck;
}

/**
 * The "Pay the café" review step: price the cart and quote it in each pay
 * token, plus the shop-wallet check. Allocates nothing: no order, no ledger bit.
 */
export async function reviewCheckout(input: {
  shopSlug: string;
  table: string;
  items: CartLine[];
  payer?: string;
  /** Tokens the payer holds beyond the allowlist, to offer as pay options. */
  held?: HeldToken[];
}): Promise<PayReview> {
  const { shop, priced } = await loadCart(input.shopSlug, input.items, input.payer);
  const [shopWallet, ...quotes] = await Promise.all([
    checkShopWallet(shop),
    ...PAY_SYMBOLS.map((sym) => checkoutQuote(priced.totalSen, sym).then(
      (quote): PayOption => ({ symbol: sym, mint: quote.pay.token.mint, available: true, reason: null, quote, check: null }),
      (e: unknown): PayOption => ({
        symbol: sym,
        mint: null,
        available: false,
        reason:
          e instanceof PayTokenUnavailableError
            ? publicConfig.cluster === "devnet"
              ? "Not on devnet"
              : "Not available here"
            : e instanceof PriceUnavailableError
              ? "Prices unavailable right now"
              : "Can't quote this right now",
        quote: null,
        check: null,
      }),
    )),
  ]);

  const others = await heldTokenOptions(priced.totalSen, input.held ?? []);
  return {
    shop: { slug: shop.slug, name: shop.name, isDemo: shop.isDemo, table: input.table },
    lines: priced.lines,
    totalSen: priced.totalSen,
    options: [...quotes, ...others],
    shopWallet,
  };
}

/**
 * Pay options for tokens the app doesn't settle in.
 *
 * This is where the token checks stop being a page someone might read and
 * become a gate: a token the checks say you can't sell is not offered as a
 * way to pay, with the reason on the row. Getting that wrong in the lenient
 * direction means letting someone swap a café lunch for a token they cannot
 * get out of, so an absent verdict blocks too - not knowing is not a yes.
 */
async function heldTokenOptions(totalSen: number, held: HeldToken[]): Promise<PayOption[]> {
  return Promise.all(
    held.map(async (h): Promise<PayOption> => {
      const base = {
        symbol: h.symbol ?? "Unknown token",
        mint: h.mint,
        check: h.verdict ? { verdict: h.verdict, headline: h.headline } : null,
      };
      if (h.verdict !== "looks-ok" && h.verdict !== "careful") {
        return {
          ...base,
          available: false,
          reason: h.verdict === "cant-use" ? (h.headline ?? "The checks say you can't use this token") : "We couldn't check this token",
          quote: null,
        };
      }
      try {
        const quote = await heldTokenQuote(totalSen, {
          mint: h.mint,
          symbol: h.symbol,
          decimals: h.decimals,
          priceUsd: h.priceUsd,
          tokenProgram: h.tokenProgram,
        });
        return { ...base, available: true, reason: null, quote };
      } catch {
        return { ...base, available: false, reason: "Can't quote this right now", quote: null };
      }
    }),
  );
}

export interface CreatedCheckout {
  orderId: string;
  orderSeq: number;
  memo: string;
  shop: { slug: string; name: string; isDemo: boolean; table: string };
  lines: ReturnType<typeof priceCart>["lines"];
  quote: CheckoutQuote;
  route: { label: string; payInBase: string; maxPayInBase: string } | null;
  /** What the customer pays: exact for direct payments, Jupiter's quote for swaps. */
  payAmountBase: string;
  shopWallet: ShopWalletCheck;
  transaction: BuiltTransaction | null;
  expiresAt: string;
}

type CheckoutInput = {
  shopSlug: string;
  table: string;
  items: CartLine[];
  payer: string;
  /** The mint to pay with. Any token the payer holds, checked server-side. */
  payWith?: string;
  /**
   * Open the order to any wallet, for the payment QR. The intent is signed
   * with OPEN_PAYER and no transaction is built here, because the payer isn't
   * known until someone scans. `payer` is still required: it's whoever asked
   * for the QR, and their daily cap is what the order is held against.
   */
  openPayer?: boolean;
  /**
   * One share of a split table bill (D53), set only by createSplit below.
   *
   * The cart is still priced from the shop's own menu and checked in full -
   * a share never lets a client name its own price - but this order is for
   * `shareSen` of that bill instead of all of it.
   */
  split?: { groupId: string; index: number; ways: number; shareSen: number };
};

/**
 * One share of a priced bill, as a receipt of its own.
 *
 * The share carries a single line naming which share it is, rather than a
 * copy of the table's items: four people paying for one table have not each
 * bought a kopi, and a café reading four identical item lists would have no
 * way to tell the split from four separate orders. The bill's items stay on
 * the table's own screen, where they were ordered.
 */
function shareOf(billed: ReturnType<typeof priceCart>, split: NonNullable<CheckoutInput["split"]>): ReturnType<typeof priceCart> {
  const name = shareLabel(split.index, split.ways);
  return {
    lines: [{ itemId: `split:${split.groupId}`, name, qty: 1, unitSen: split.shareSen, lineSen: split.shareSen }],
    totalSen: split.shareSen,
  };
}

export async function createCheckout(input: CheckoutInput): Promise<CreatedCheckout> {
  programId();
  const { shop, priced: billed } = await loadCart(input.shopSlug, input.items, input.payer);
  // A share is priced from the same checked bill, so the menu still decides
  // what the table owes and the split only decides who owes which part of it.
  const priced = input.split ? shareOf(billed, input.split) : billed;
  const orderId = `ord_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const expiresAt = BigInt(Math.floor(Date.now() / 1000) + Math.min(INTENT_TTL_SECS, MAX_INTENT_TTL_SECS));
  // The per-wallet daily limit (RM 200 a day on mainnet during judging). The
  // amount is held under the order id until it's paid or the intent runs out,
  // so orders opened in parallel can't each pass the limit.
  await reserveDailyCap({ wallet: input.payer, amountSen: BigInt(priced.totalSen), kind: "order", id: orderId, expiresAt: new Date(Number(expiresAt) * 1000) });
  try {
    const out = await buildCheckout(input, shop, priced, orderId, expiresAt);
    if (!out.transaction) await releaseHold(orderId);
    return out;
  } catch (e) {
    await releaseHold(orderId).catch(() => undefined);
    throw e;
  }
}

async function buildCheckout(
  input: CheckoutInput,
  shop: Shop,
  priced: ReturnType<typeof priceCart>,
  orderId: string,
  expiresAt: bigint,
): Promise<CreatedCheckout> {
  const pid = programId();
  const payer = address(input.payer);

  let quote = await quoteForMint(priced.totalSen, input.payer, input.payWith);
  // Money from a deposit that's still being checked isn't used to pay (D19).
  // An open order has no payer to check a balance on; the wallet that scans
  // pays from its own, and the transfer simply fails if it's short.
  if (quote.ok && !input.openPayer) await assertSpendable(input.payer, quote.pay.token, BigInt(quote.pay.estimateBase));
  const settleMint = address(quote.settle.token.mint);
  const tokenProgram = address(quote.settle.token.tokenProgram);
  const settleAmount = BigInt(quote.settle.amountBase);
  const shopAddress = await shopPda(pid, shopIdFromSlug(shop.slug));

  const shopWallet = await checkShopWallet(shop);
  if (quote.ok && !shopWallet.ok) quote = { ...quote, ok: false, reason: shopWallet.detail };

  // Quote the swap before allocating the order, so the order records the
  // amount the customer is asked to pay.
  let jq: Awaited<ReturnType<typeof quoteExactOut>> | null = null;
  if (quote.ok && quote.swap) {
    jq = await quoteExactOut({
      inputMint: quote.pay.token.mint,
      outputMint: quote.settle.token.mint,
      outAmount: settleAmount,
      slippageBps: SWAP_SLIPPAGE_BPS,
    });
    if (!routeAgrees(BigInt(jq.inAmount), BigInt(quote.pay.estimateBase))) {
      quote = { ...quote, ok: false, reason: "Jupiter's price is too far from CoinGecko's. Try again in a minute." };
      jq = null;
    }
  }
  const payAmount = jq ? BigInt(jq.inAmount) : BigInt(quote.pay.estimateBase);

  // Allocate the ledger bit atomically: one order_seq per order, forever.
  const db = await getDb();
  // A database restored from backup could hand out a number that's already
  // paid on-chain (the program would refuse it as AlreadyPaid): skip those.
  let orderSeq = -1;
  for (let tries = 0; tries < 3 && orderSeq < 0; tries++) {
    const [seqRow] = await db
      .update(shops)
      .set({ nextOrderSeq: sql`${shops.nextOrderSeq} + 1` })
      .where(eq(shops.id, shop.id))
      .returning({ seq: sql<number>`${shops.nextOrderSeq} - 1` });
    const seq = Number(seqRow!.seq);
    const used = await ledgerBitSet(pid, shopAddress, seq).catch(() => {
      throw new CheckoutError("Couldn't reach Solana. Try again in a minute.", 503);
    });
    if (!used) orderSeq = seq;
  }
  if (orderSeq < 0) throw new CheckoutError("This shop's order numbers are out of step with Solana. Ask the café to contact Splashz.", 409);

  const memo = `SPL-${orderId}`;

  // The pay instruction built below passes no fee account, so the intent must
  // carry a zero fee. Wire feeToken through before turning SPLASH_FEE_BPS on.
  if (SPLASH_FEE_BPS !== 0) throw new CheckoutError("Checkout is being updated. Try again soon.", 503);
  const intentPayer = input.openPayer ? OPEN_PAYER : payer;
  const intent = encodeIntent({ shop: shopAddress, orderSeq, mint: settleMint, amount: settleAmount, fee: 0n, payer: intentPayer, expiresAt });
  const { signature, publicKey } = signIntent(intent);

  await db.insert(orders).values({
    id: orderId,
    shopId: shop.id,
    table: input.table,
    itemsJson: priced.lines,
    totalMyrSen: priced.totalSen,
    orderSeq,
    payMint: quote.pay.token.mint,
    payAmountBase: payAmount,
    payRateMicro: BigInt(quote.payRateMicro),
    settleMint: settleMint,
    settleAmountBase: settleAmount,
    payer: input.openPayer ? null : input.payer,
    referencePubkey: `${shopAddress}:${orderSeq}`,
    memo,
    status: "created",
    intentExpiresAt: new Date(Number(expiresAt) * 1000),
    splitGroupId: input.split?.groupId ?? null,
    splitIndex: input.split?.index ?? null,
    splitWays: input.split?.ways ?? null,
  });

  const base: CreatedCheckout = {
    orderId,
    orderSeq,
    memo,
    shop: { slug: shop.slug, name: shop.name, isDemo: shop.isDemo, table: input.table },
    lines: priced.lines,
    quote,
    route: null,
    payAmountBase: payAmount.toString(),
    shopWallet,
    transaction: null,
    expiresAt: new Date(Number(expiresAt) * 1000).toISOString(),
  };
  if (!quote.ok) return base;
  // A payment QR carries no payer, so there is nothing to build yet. The
  // transaction is made when a wallet scans and names itself, in
  // buildOpenPayment below.
  if (input.openPayer) return base;

  const pay = await payInstruction({
    programId: pid,
    payer,
    shop: shopAddress,
    settlementWallet: address(shop.walletAddress),
    mint: settleMint,
    tokenProgram,
    orderSeq,
  });
  const ed25519 = ed25519Instruction(publicKey, signature, intent);

  // MYRC direct (and devnet USDC) has no swap: the same `pay` instruction
  // moves the settle token from the customer's account to the shop's.
  if (!jq) {
    base.transaction = await buildCheckoutTransaction({ payer, swapInstructions: [], lookupTables: [], ed25519, pay, memo });
    return base;
  }

  // The swap plus ed25519, pay and memo must fit in one 1,232-byte
  // transaction. If Jupiter's route is too wide, ask for a narrower one.
  for (let i = 0; i < SWAP_MAX_ACCOUNTS.length; i++) {
    if (i > 0) {
      const narrower = await quoteExactOut({
        inputMint: quote.pay.token.mint,
        outputMint: quote.settle.token.mint,
        outAmount: settleAmount,
        slippageBps: SWAP_SLIPPAGE_BPS,
        maxAccounts: SWAP_MAX_ACCOUNTS[i],
      }).catch(() => null);
      if (!narrower || !routeAgrees(BigInt(narrower.inAmount), BigInt(quote.pay.estimateBase))) continue;
      jq = narrower;
      await db.update(orders).set({ payAmountBase: BigInt(jq.inAmount) }).where(eq(orders.id, orderId));
      base.payAmountBase = jq.inAmount;
    }
    const swapIxs = await swapInstructions(jq, input.payer);
    base.route = { label: swapIxs.routeLabel, payInBase: jq.inAmount, maxPayInBase: jq.otherAmountThreshold };
    try {
      base.transaction = await buildCheckoutTransaction({
        payer,
        swapInstructions: swapIxs.instructions,
        lookupTables: swapIxs.lookupTables,
        ed25519,
        pay,
        memo,
      });
      return base;
    } catch (e) {
      if (!(e instanceof TxTooLargeError)) throw e;
    }
  }
  base.route = null;
  base.quote = { ...quote, ok: false, reason: "This swap route is too big for one payment right now. Try again in a minute, or pay in MYRC." };
  return base;
}

export interface OrderView {
  id: string;
  orderSeq: number;
  status: OrderStatus;
  table: string;
  lines: ReturnType<typeof priceCart>["lines"];
  totalSen: number;
  settleMint: string;
  settleAmountBase: string;
  payMint: string | null;
  /** What the customer paid in the pay token (exact once verified). */
  payAmountBase: string | null;
  /** RM per 1 pay token in millionths, at quote time. */
  payRateMicro: string | null;
  txSig: string | null;
  createdAt: string;
  paidAt: string | null;
  /** When the café marked it served. */
  servedAt: string | null;
  /**
   * Which share of a split table bill this order is (D53), or null for an
   * ordinary order. The café's board reads it to show one table's shares as
   * one bill instead of four unrelated orders that happen to share a table.
   */
  split: { groupId: string; index: number; ways: number } | null;
  shop: { slug: string; name: string; isDemo: boolean };
}

export function toView(o: Order, shop: Pick<Shop, "slug" | "name" | "isDemo">): OrderView {
  return {
    id: o.id,
    orderSeq: o.orderSeq,
    // As last checked against Solana (verifyOrder, reconcileShop), never by the clock alone.
    status: o.status,
    table: o.table,
    lines: o.itemsJson as OrderView["lines"],
    totalSen: o.totalMyrSen,
    settleMint: o.settleMint,
    settleAmountBase: o.settleAmountBase.toString(),
    payMint: o.payMint,
    payAmountBase: o.payAmountBase?.toString() ?? null,
    payRateMicro: o.payRateMicro?.toString() ?? null,
    txSig: o.txSig,
    createdAt: o.createdAt.toISOString(),
    paidAt: o.paidAt?.toISOString() ?? null,
    servedAt: o.servedAt?.toISOString() ?? null,
    split: o.splitGroupId && o.splitWays ? { groupId: o.splitGroupId, index: o.splitIndex ?? 0, ways: o.splitWays } : null,
    shop: { slug: shop.slug, name: shop.name, isDemo: shop.isDemo },
  };
}

/** Why an open order can't be paid right now, or null when it can. */
export type OpenPaymentRefusal =
  | "not-found"
  | "not-open"
  | "already-paid"
  | "expired"
  | "needs-swap";

export interface OpenPayment {
  transaction: BuiltTransaction;
  shop: Shop;
  order: Order;
}

/**
 * The transaction for a payment QR, built for the wallet that scanned it.
 *
 * The intent is rebuilt from the order's own stored fields and signed again.
 * It is the same 132 bytes every time - shop, order number, mint, amount and
 * expiry were fixed when the order was made - so scanning twice cannot change
 * what is being paid, and the ledger bit still settles it exactly once.
 *
 * A swap is refused rather than attempted: Jupiter's route would have to be
 * quoted against a wallet we have only just met, inside a request a wallet is
 * waiting on. Where pay and settle are the same token (devnet USDC, or MYRC
 * direct on mainnet) no swap is needed and the QR works.
 */
export interface SplitShare {
  orderId: string;
  index: number;
  /** "Share 2 of 4". */
  label: string;
  shareSen: number;
  status: OrderStatus;
}

export interface CreatedSplit {
  groupId: string;
  ways: number;
  /** The whole bill, which the shares add back up to exactly. */
  totalSen: number;
  shop: { slug: string; name: string; isDemo: boolean; table: string };
  shares: SplitShare[];
  /**
   * Whether an outside wallet can pay these QRs. A bill that needs a Jupiter
   * swap on the way to the shop's token can only be paid inside the app
   * (/api/pay refuses it), so the table is told that up front rather than
   * after four people have scanned.
   */
  qrPayable: boolean;
  expiresAt: string;
}

/**
 * Split one table's bill into shares that each person pays from their own
 * wallet (D53).
 *
 * Each share is created as an ordinary open order: its own order number, its
 * own signed intent, its own bit in the shop's on-chain ledger, its own
 * Solana Pay QR. The program never learns that a split happened, which is
 * the point - there is no partial-payment path to get wrong, no pooled
 * balance, and a share that goes unpaid simply expires like any other order
 * while the paid shares stay paid.
 *
 * Shares are made one at a time, not in parallel: each one takes an order
 * number from the shop's counter and checks that number against the chain,
 * and a row of those is easier to reason about than six at once. If one
 * fails, the shares already made are left to expire on their own clock and
 * the caller is told the split failed.
 */
export async function createSplit(input: { shopSlug: string; table: string; items: CartLine[]; payer: string; ways: number }): Promise<CreatedSplit> {
  programId();
  // Price and check the whole bill once before taking any order numbers, so
  // a bad cart or a bill too small to divide fails before anything is made.
  const { shop, priced } = await loadCart(input.shopSlug, input.items, input.payer);
  let amounts: number[];
  try {
    amounts = splitSen(priced.totalSen, input.ways);
  } catch (e) {
    if (e instanceof SplitError) throw new CheckoutError(e.message);
    throw e;
  }

  const groupId = `spl_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const shares: SplitShare[] = [];
  let qrPayable = true;
  let expiresAt = "";
  for (const [index, shareSen] of amounts.entries()) {
    const made = await createCheckout({
      shopSlug: input.shopSlug,
      table: input.table,
      items: input.items,
      payer: input.payer,
      openPayer: true,
      split: { groupId, index, ways: input.ways, shareSen },
    });
    // Every share quotes the same pair, so one answer covers the table.
    if (made.quote.swap) qrPayable = false;
    expiresAt = made.expiresAt;
    shares.push({ orderId: made.orderId, index, label: shareLabel(index, input.ways), shareSen, status: "created" });
  }

  return {
    groupId,
    ways: input.ways,
    totalSen: priced.totalSen,
    shop: { slug: shop.slug, name: shop.name, isDemo: shop.isDemo, table: input.table },
    shares,
    qrPayable,
    expiresAt,
  };
}

/** The shares of one split and how far along it is, for the table and the café. */
export async function getSplit(groupId: string): Promise<(CreatedSplit & { progress: ReturnType<typeof splitProgress> }) | null> {
  const db = await getDb();
  const rows = await db.select().from(orders).where(eq(orders.splitGroupId, groupId)).orderBy(orders.splitIndex);
  if (rows.length === 0) return null;
  const [shop] = await db.select().from(shops).where(eq(shops.id, rows[0]!.shopId));
  const ways = rows[0]!.splitWays ?? rows.length;
  const shares: SplitShare[] = rows.map((o) => ({
    orderId: o.id,
    index: o.splitIndex ?? 0,
    label: shareLabel(o.splitIndex ?? 0, ways),
    shareSen: o.totalMyrSen,
    status: o.status,
  }));
  return {
    groupId,
    ways,
    totalSen: rows.reduce((sum, o) => sum + o.totalMyrSen, 0),
    shop: { slug: shop?.slug ?? "", name: shop?.name ?? "", isDemo: shop?.isDemo ?? false, table: rows[0]!.table },
    shares,
    // Read back from the shares rather than assumed: a share whose pay token
    // isn't the shop's settlement token went through a swap, and /api/pay
    // refuses those, so saying "yes" here would promise a code that can't be
    // scanned.
    qrPayable: rows.every((o) => o.payMint === o.settleMint),
    expiresAt: rows[0]!.intentExpiresAt?.toISOString() ?? "",
    progress: splitProgress(shares),
  };
}

export async function buildOpenPayment(
  orderId: string,
  account: string,
): Promise<{ ok: true; value: OpenPayment } | { ok: false; reason: OpenPaymentRefusal }> {
  const pid = programId();
  const found = await getOrder(orderId);
  if (!found) return { ok: false, reason: "not-found" };
  const { order, shop } = found;
  if (order.payer !== null) return { ok: false, reason: "not-open" };
  if (order.status === "paid") return { ok: false, reason: "already-paid" };
  const expiresAt = order.intentExpiresAt;
  if (!expiresAt || expiresAt.getTime() <= Date.now()) return { ok: false, reason: "expired" };
  if (order.payMint && order.payMint !== order.settleMint) return { ok: false, reason: "needs-swap" };

  const payer = address(account);
  const settleMint = address(order.settleMint);
  const settle = tokenByMint(publicConfig.cluster, order.settleMint);
  const tokenProgram = address(settle?.tokenProgram ?? TOKEN_PROGRAM);
  const shopAddress = await shopPda(pid, shopIdFromSlug(shop.slug));

  const intent = encodeIntent({
    shop: shopAddress,
    orderSeq: order.orderSeq,
    mint: settleMint,
    amount: order.settleAmountBase,
    fee: 0n,
    payer: OPEN_PAYER,
    expiresAt: BigInt(Math.floor(expiresAt.getTime() / 1000)),
  });
  const { signature, publicKey } = signIntent(intent);

  const pay = await payInstruction({
    programId: pid,
    payer,
    shop: shopAddress,
    settlementWallet: address(shop.walletAddress),
    mint: settleMint,
    tokenProgram,
    orderSeq: order.orderSeq,
  });
  const transaction = await buildCheckoutTransaction({
    payer,
    swapInstructions: [],
    lookupTables: [],
    ed25519: ed25519Instruction(publicKey, signature, intent),
    pay,
    memo: order.memo,
  });
  return { ok: true, value: { transaction, shop, order } };
}

export async function getOrder(orderId: string): Promise<{ order: Order; shop: Shop } | null> {
  const db = await getDb();
  const rows = await db.select().from(orders).innerJoin(shops, eq(orders.shopId, shops.id)).where(eq(orders.id, orderId));
  const r = rows[0];
  return r ? { order: r.orders, shop: r.shops } : null;
}

export async function fetchObserved(signature: string): Promise<ObservedTransaction | null> {
  const tx = await withRpc((rpc) =>
    rpc
      .getTransaction(signature as Parameters<typeof rpc.getTransaction>[0], {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0,
        encoding: "json",
      })
      .send(),
  );
  if (!tx?.meta) return null;
  return {
    err: tx.meta.err,
    logs: tx.meta.logMessages ?? [],
    preTokenBalances: (tx.meta.preTokenBalances ?? []).map((b) => ({
      accountIndex: b.accountIndex,
      mint: b.mint,
      owner: b.owner,
      uiTokenAmount: { amount: b.uiTokenAmount.amount },
    })),
    postTokenBalances: (tx.meta.postTokenBalances ?? []).map((b) => ({
      accountIndex: b.accountIndex,
      mint: b.mint,
      owner: b.owner,
      uiTokenAmount: { amount: b.uiTokenAmount.amount },
    })),
  };
}

export type VerifyOutcome =
  | { status: "paid"; order: OrderView }
  | { status: "pending"; order: OrderView }
  | { status: "expired"; order: OrderView }
  | { status: "rejected"; message: string; order: OrderView };

/** A Solana transaction signature in base58. */
export const SIGNATURE_RE = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;


/** Read one order's bit on the shop's ledger page (false if the page isn't open). */
async function ledgerBitSet(pid: Address, shopAddress: Address, orderSeq: number): Promise<boolean> {
  const ledger = await ledgerPda(pid, shopAddress, ledgerPage(orderSeq));
  const info = await withRpc((rpc) => rpc.getAccountInfo(ledger, { encoding: "base64", commitment: "confirmed" }).send());
  if (!info.value) return false;
  return ledgerIsPaid(Uint8Array.from(Buffer.from(info.value.data[0], "base64")), orderSeq);
}

function isUniqueViolation(e: unknown): boolean {
  const code = (x: unknown) => (x && typeof x === "object" && "code" in x ? (x as { code?: unknown }).code : undefined);
  return code(e) === "23505" || code((e as { cause?: unknown })?.cause) === "23505";
}

/**
 * Mark an order paid. `proof` is the transaction that was checked against
 * the order (event and the shop's balance change); without it the order is
 * paid on the strength of its ledger bit alone, which only the program sets,
 * and only for this order's server-signed intent.
 */
async function markPaid(order: Order, shop: Shop, proof: { sig: string; observed: ObservedTransaction } | null): Promise<OrderView> {
  const db = await getDb();
  const next = transition(order.status, "paid");
  // Record what the customer actually paid (a swap may take less than its cap).
  const spent = proof && order.payMint && order.payer ? payerSpent(proof.observed, order.payer, order.payMint) : null;
  const set = { status: next, paidAt: new Date(), ...(spent ? { payAmountBase: spent } : {}) };
  const where = and(eq(orders.id, order.id), sql`${orders.status} <> 'paid'`);
  let updated: Order | undefined;
  try {
    [updated] = await db.update(orders).set({ ...set, ...(proof ? { txSig: proof.sig } : {}) }).where(where).returning();
  } catch (e) {
    // The same transaction already proves another order (two pays in one
    // transaction): the bit still proves this one.
    if (!isUniqueViolation(e)) throw e;
    [updated] = await db.update(orders).set(set).where(where).returning();
  }
  await releaseHold(order.id);
  const final = updated ?? (await getOrder(order.id))!.order;
  const view = toView(final, shop);
  if (updated) emitOrderEvent(shop.slug, view);
  return view;
}

/** Close an unpaid order whose intent can no longer be paid. Moves forward only. */
async function markExpired(order: Order, shop: Shop): Promise<OrderView> {
  const db = await getDb();
  const [updated] = await db
    .update(orders)
    .set({ status: "expired" })
    .where(and(eq(orders.id, order.id), inArray(orders.status, ["created", "pending"])))
    .returning();
  await releaseHold(order.id);
  return toView(updated ?? (await getOrder(order.id))!.order, shop);
}

/**
 * Check an order against Solana and move it forward. The ledger bit decides:
 * the program sets it in the same instruction that moves the money, so a set
 * bit means paid and a clear bit (past the intent's expiry) means no money
 * moved. The transaction itself is found for the receipt: the one the payer
 * reported, else a recent one on the ledger page.
 *
 * `report` is the payer's own signature, sent by their app with their wallet
 * proof; it's stored as unproven (`pending_sig`) until it checks out.
 */
export async function verifyOrder(orderId: string, report?: { signature: string; wallet: string }): Promise<VerifyOutcome> {
  const found = await getOrder(orderId);
  if (!found) throw new CheckoutError("Order not found.", 404);
  let { order } = found;
  const { shop } = found;
  if (order.status === "paid") return { status: "paid", order: toView(order, shop) };
  // null on an open order (a payment QR): any wallet may have settled it, so
  // the event's payer is whatever scanned, and verifyPayment skips that check.
  const payer = order.payer;

  if (report) {
    if (!SIGNATURE_RE.test(report.signature)) throw new CheckoutError("That isn't a Solana signature.");
    if (report.wallet !== payer) throw new CheckoutError("Only the person paying can report this payment.", 403);
    if (order.status === "created" || order.status === "pending") {
      const db = await getDb();
      const [u] = await db
        .update(orders)
        .set({ status: "pending", pendingSig: report.signature })
        .where(and(eq(orders.id, order.id), inArray(orders.status, ["created", "pending"])))
        .returning();
      if (u) order = u;
    }
  }

  const pid = programId();
  const shopAddress = await shopPda(pid, shopIdFromSlug(shop.slug));
  const want = {
    programId: pid,
    onchainShop: shopAddress,
    orderSeq: order.orderSeq,
    settleMint: order.settleMint,
    settleAmountBase: order.settleAmountBase,
    settlementWallet: shop.walletAddress,
    payer,
  };
  const check = async (sig: string) => {
    const observed = await fetchObserved(sig);
    return observed ? { sig, observed, result: verifyPayment(observed, want) } : null;
  };

  let bitSet: boolean;
  try {
    bitSet = await ledgerBitSet(pid, shopAddress, order.orderSeq);
  } catch {
    // Solana unreachable: say nothing new, the next check will.
    return { status: "pending", order: toView(order, shop) };
  }
  const reported = report?.signature ?? order.pendingSig;

  if (!bitSet) {
    // The reported transaction may be confirmed a moment before the ledger read.
    const seen = reported ? await check(reported) : null;
    if (seen?.result.ok) return { status: "paid", order: await markPaid(order, shop, seen) };
    if (ledgerDecision(false, order.intentExpiresAt) === "expired") return { status: "expired", order: await markExpired(order, shop) };
    const view = toView(order, shop);
    if (report && seen && !seen.result.ok) return { status: "rejected", message: VERIFY_MESSAGES[seen.result.reason], order: view };
    return { status: "pending", order: view };
  }

  // Paid on-chain. Find the transaction for the receipt.
  const candidates = reported ? [reported] : [];
  const ledger = await ledgerPda(pid, shopAddress, ledgerPage(order.orderSeq));
  const recent = await withRpc((rpc) => rpc.getSignaturesForAddress(ledger, { limit: 25, commitment: "confirmed" }).send()).catch(() => []);
  for (const s of recent) if (s.err === null && !candidates.includes(s.signature)) candidates.push(s.signature);
  for (const sig of candidates) {
    const seen = await check(sig).catch(() => null);
    if (seen?.result.ok) return { status: "paid", order: await markPaid(order, shop, seen) };
  }
  // The bit alone (for example, logs cut short so the event can't be read).
  return { status: "paid", order: await markPaid(order, shop, null) };
}

/**
 * Bring a shop's open orders up to date from its ledger: one account read
 * per ledger page, so the café sees a payment even if the customer's app
 * closed before it reported back. Throttled per shop.
 */
const lastReconcile = new Map<string, number>();
const RECONCILE_EVERY_MS = 5_000;
const RECONCILE_WINDOW_MS = 2 * 3600_000;

export async function reconcileShop(shop: Shop): Promise<void> {
  if (!publicConfig.programId) return;
  const now = Date.now();
  if (now - (lastReconcile.get(shop.id) ?? 0) < RECONCILE_EVERY_MS) return;
  lastReconcile.set(shop.id, now);
  const db = await getDb();
  const open = await db
    .select()
    .from(orders)
    .where(and(eq(orders.shopId, shop.id), inArray(orders.status, ["created", "pending"]), gte(orders.createdAt, new Date(now - RECONCILE_WINDOW_MS))))
    .limit(200);
  if (open.length === 0) return;
  const pid = programId();
  const shopAddress = await shopPda(pid, shopIdFromSlug(shop.slug));
  const pages = new Map<number, Order[]>();
  for (const o of open) pages.set(ledgerPage(o.orderSeq), [...(pages.get(ledgerPage(o.orderSeq)) ?? []), o]);
  for (const [page, list] of pages) {
    const ledger = await ledgerPda(pid, shopAddress, page);
    const info = await withRpc((rpc) => rpc.getAccountInfo(ledger, { encoding: "base64", commitment: "confirmed" }).send());
    const data = info.value ? Uint8Array.from(Buffer.from(info.value.data[0], "base64")) : null;
    for (const o of list) {
      const decision = ledgerDecision(Boolean(data && ledgerIsPaid(data, o.orderSeq)), o.intentExpiresAt, now);
      // verifyOrder also finds the transaction for the receipt.
      if (decision === "paid") await verifyOrder(o.id).catch(() => undefined);
      else if (decision === "expired") await markExpired(o, shop);
    }
  }
}

export async function shopFeed(slug: string, sinceHours = 24) {
  const db = await getDb();
  const [shop] = await db.select().from(shops).where(eq(shops.slug, slug));
  if (!shop) return null;
  // Orders the customer paid but whose app never reported back.
  await reconcileShop(shop).catch(() => undefined);
  const since = new Date(Date.now() - sinceHours * 3600_000);
  const rows = await db
    .select()
    .from(orders)
    .where(and(eq(orders.shopId, shop.id), eq(orders.status, "paid"), gte(orders.paidAt, since)))
    .orderBy(desc(orders.paidAt))
    .limit(100);
  return { shop, orders: rows.map((o) => toView(o, shop)) };
}

export class NotOwnerError extends CheckoutError {
  constructor() {
    super("Only the shop's owner can do that.", 401);
  }
}

/**
 * The café marks a paid order served. Idempotent: a second tap keeps the
 * first time. `authorised` is the owner check, done by the caller.
 */
export async function markServed(orderId: string, authorised: (shop: Shop) => boolean): Promise<OrderView> {
  const found = await getOrder(orderId);
  if (!found) throw new CheckoutError("Order not found.", 404);
  const { order, shop } = found;
  if (!authorised(shop)) throw new NotOwnerError();
  if (order.status !== "paid") throw new CheckoutError("Only paid orders can be marked served.", 409);
  if (order.servedAt) return toView(order, shop);
  const db = await getDb();
  const [updated] = await db
    .update(orders)
    .set({ servedAt: new Date() })
    .where(and(eq(orders.id, order.id), isNull(orders.servedAt)))
    .returning();
  return toView(updated ?? (await getOrder(order.id))!.order, shop);
}

export const _internal = { getBase58Decoder, associatedTokenAddress };
