import "server-only";
import { and, asc, count, eq, inArray } from "drizzle-orm";
import { address, type Address } from "@solana/kit";
import { getDb } from "@/server/db";
import { linkedWallets, menuItems, orders, shops, users, type Shop } from "@/server/db/schema";
import { ApiError } from "@/server/errors";
import { MissingEnvError, serverEnv } from "@/server/env";
import { ADDRESS_RE, requireWallet } from "@/server/wallet-auth";
import { withRpc } from "@/server/solana";
import { buildAndSimulate, type BuiltTransaction } from "@/server/tx";
import { publicConfig } from "@/lib/config";
import { SPLASH_FEE_BPS, takesOrders, type ShopStatus } from "@/lib/shops";
import { adminSort, allowedActions, nextStatus, rejectReasonSchema, type AdminAction } from "@/lib/shop-applications";
import { associatedTokenAddress, configPda, shopIdFromSlug, shopPda } from "@/lib/solana/splash-pay";
import { settlementToken } from "@/lib/solana/tokens";
import {
  decodeConfigAccount,
  decodeShopAccount,
  openLedgerPageInstruction,
  registerShopInstruction,
  shopReadiness,
  type OnchainShop,
} from "@/lib/solana/shop-admin";

// The admin area (admin.splashz.xyz). Only wallets in ADMIN_WALLETS, each
// proving itself with a fresh wallet-proof signature on every call. Admins
// approve, reject (with a reason the owner sees), pause and take shops live;
// approved_by records which wallet approved.
//
// Going live needs the shop registered on-chain (register_shop plus ledger
// page 0). The server only builds that transaction: the program admin signs
// it in their own wallet. The server never signs anything here.

/** ADMIN_WALLETS as a set of valid addresses. Anything malformed is ignored. */
export function adminWallets(raw = serverEnv().ADMIN_WALLETS ?? ""): Set<string> {
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => ADDRESS_RE.test(s)),
  );
}

/**
 * The admin wallet behind this request: 401 without a valid proof, 403 if it
 * isn't an admin. Changes (`fresh`) need a proof from the last 10 minutes.
 */
export function requireAdmin(req: Request, opts: { fresh?: boolean } = {}): string {
  const wallet = requireWallet(req, opts);
  const admins = adminWallets();
  if (admins.size === 0) throw new MissingEnvError("ADMIN_WALLETS");
  if (!admins.has(wallet)) throw new ApiError(403, "This wallet isn't a Splashz admin.");
  return wallet;
}

export interface AdminShopRow {
  id: string;
  slug: string;
  name: string;
  category: string;
  city: string | null;
  status: ShopStatus;
  isDemo: boolean;
  takesOrders: boolean;
  ownerWallet: string | null;
  settlementWallet: string;
  menuCount: number;
}

export async function listForAdmin(): Promise<AdminShopRow[]> {
  const db = await getDb();
  const rows = await db.select().from(shops);
  const ownerIds = rows.map((r) => r.ownerUserId).filter((x): x is string => Boolean(x));
  const owners = ownerIds.length
    ? await db.select({ id: users.id, wallet: users.walletAddress }).from(users).where(inArray(users.id, ownerIds))
    : [];
  const ownerWallet = new Map(owners.map((o) => [o.id, o.wallet]));
  const counts = rows.length
    ? await db
        .select({ shopId: menuItems.shopId, n: count() })
        .from(menuItems)
        .where(and(inArray(menuItems.shopId, rows.map((r) => r.id)), eq(menuItems.active, true)))
        .groupBy(menuItems.shopId)
    : [];
  const menuCount = new Map(counts.map((c) => [c.shopId, Number(c.n)]));
  return adminSort(
    rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      category: r.category,
      city: r.city,
      status: r.status as ShopStatus,
      isDemo: r.isDemo,
      takesOrders: takesOrders(r),
      ownerWallet: r.ownerUserId ? (ownerWallet.get(r.ownerUserId) ?? null) : null,
      settlementWallet: r.walletAddress,
      menuCount: menuCount.get(r.id) ?? 0,
    })),
  );
}

async function shopById(id: string): Promise<Shop> {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw new ApiError(404, "No shop with that id.");
  const db = await getDb();
  const [row] = await db.select().from(shops).where(eq(shops.id, id));
  if (!row) throw new ApiError(404, "No shop with that id.");
  return row;
}

export type SettlementProof =
  | { kind: "owner-splash-wallet" }
  | { kind: "owner-linked-wallet"; wallet: string; linkedAt: string }
  | { kind: "not-proven" };

export interface AdminShopDetail extends AdminShopRow {
  ssmNo: string | null;
  /** The latest rejection, kept after the owner sends it again so the next review can see it. */
  rejectReason: string | null;
  rejectedAt: string | null;
  approvedBy: string | null;
  onchainShop: string | null;
  nextOrderSeq: number;
  orderCount: number;
  settlementProof: SettlementProof;
  menu: Array<{ name: string; description: string; priceMyrSen: number; active: boolean }>;
  actions: AdminAction[];
}

export async function detailForAdmin(id: string): Promise<AdminShopDetail> {
  const shop = await shopById(id);
  const db = await getDb();
  const [owner] = shop.ownerUserId ? await db.select().from(users).where(eq(users.id, shop.ownerUserId)) : [];
  const menu = await db
    .select({ name: menuItems.name, description: menuItems.description, priceMyrSen: menuItems.priceMyrSen, active: menuItems.active })
    .from(menuItems)
    .where(eq(menuItems.shopId, shop.id))
    .orderBy(asc(menuItems.sort));
  const [{ n }] = (await db.select({ n: count() }).from(orders).where(eq(orders.shopId, shop.id))) as [{ n: number }];

  let settlementProof: SettlementProof = { kind: "not-proven" };
  if (owner?.walletAddress && owner.walletAddress === shop.walletAddress) settlementProof = { kind: "owner-splash-wallet" };
  else if (owner) {
    const [lw] = await db
      .select()
      .from(linkedWallets)
      .where(and(eq(linkedWallets.userId, owner.id), eq(linkedWallets.address, shop.walletAddress)));
    if (lw) settlementProof = { kind: "owner-linked-wallet", wallet: lw.kind, linkedAt: lw.linkedAt.toISOString() };
  }

  const status = shop.status as ShopStatus;
  return {
    id: shop.id,
    slug: shop.slug,
    name: shop.name,
    category: shop.category,
    city: shop.city,
    status,
    isDemo: shop.isDemo,
    takesOrders: takesOrders(shop),
    ownerWallet: owner?.walletAddress ?? null,
    settlementWallet: shop.walletAddress,
    menuCount: menu.filter((m) => m.active).length,
    ssmNo: shop.ssmNo,
    rejectReason: shop.rejectReason,
    rejectedAt: shop.rejectedAt ? shop.rejectedAt.toISOString() : null,
    approvedBy: shop.approvedBy,
    onchainShop: shop.onchainShop,
    nextOrderSeq: shop.nextOrderSeq,
    orderCount: Number(n),
    settlementProof,
    menu,
    actions: allowedActions(status),
  };
}

// ------------------------------------------------------------ on-chain

function programId(): Address {
  if (!publicConfig.programId) throw new MissingEnvError("NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID");
  return address(publicConfig.programId);
}

export interface OnchainStatus {
  programId: string | null;
  shopPda: string | null;
  /** The program's on-chain admin (Config.admin): the only wallet that can register shops. */
  programAdmin: string | null;
  youAreProgramAdmin: boolean;
  registered: boolean;
  settlementWallet: string | null;
  status: "live" | "suspended" | null;
  ledgerPages: number;
  ready: boolean;
  problems: string[];
}

async function readAccounts(addresses: Address[]): Promise<Array<Uint8Array | null>> {
  const res = await withRpc((rpc) => rpc.getMultipleAccounts(addresses, { encoding: "base64", commitment: "confirmed" }).send());
  return res.value.map((a) => (a ? new Uint8Array(Buffer.from(a.data[0], "base64")) : null));
}

async function readOnchain(shop: Shop): Promise<{
  pid: Address;
  pda: Address;
  programAdmin: string | null;
  onchain: OnchainShop | null;
  /** null when the shop has no valid settlement wallet to check. */
  settleAccountExists: boolean | null;
}> {
  const pid = programId();
  const settle = settlementToken(publicConfig.cluster);
  const hasWallet = ADDRESS_RE.test(shop.walletAddress);
  const [cfg, pda, ata] = await Promise.all([
    configPda(pid),
    shopPda(pid, shopIdFromSlug(shop.slug)),
    hasWallet ? associatedTokenAddress(address(shop.walletAddress), address(settle.mint), address(settle.tokenProgram)) : null,
  ]);
  const [cfgData, shopData, ataData] = await readAccounts(ata ? [cfg, pda, ata] : [cfg, pda]);
  const config = cfgData ? decodeConfigAccount(cfgData) : null;
  return {
    pid,
    pda,
    programAdmin: config?.admin ?? null,
    onchain: shopData ? decodeShopAccount(shopData) : null,
    settleAccountExists: ata ? Boolean(ataData) : null,
  };
}

function readinessWant(shop: Shop, settleAccountExists: boolean | null) {
  return {
    settlementWallet: shop.walletAddress,
    isDemo: shop.isDemo,
    settleAccountExists: settleAccountExists ?? undefined,
    settleSymbol: settlementToken(publicConfig.cluster).symbol,
  };
}

export async function onchainStatus(id: string, adminWallet: string): Promise<OnchainStatus> {
  const shop = await shopById(id);
  if (!publicConfig.programId) {
    return {
      programId: null,
      shopPda: null,
      programAdmin: null,
      youAreProgramAdmin: false,
      registered: false,
      settlementWallet: null,
      status: null,
      ledgerPages: 0,
      ready: false,
      problems: ["Payments aren't switched on here yet: NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID isn't set."],
    };
  }
  const { pid, pda, programAdmin, onchain, settleAccountExists } = await readOnchain(shop);
  const r = shopReadiness(onchain, readinessWant(shop, settleAccountExists));
  const problems = [...r.problems];
  if (!programAdmin) problems.unshift("The program isn't initialised on this cluster yet (initialize).");
  return {
    programId: pid,
    shopPda: pda,
    programAdmin,
    youAreProgramAdmin: programAdmin === adminWallet,
    registered: Boolean(onchain),
    settlementWallet: onchain?.settlementWallet ?? null,
    status: onchain?.status ?? null,
    ledgerPages: onchain?.ledgerPages ?? 0,
    ready: r.ready && Boolean(programAdmin),
    problems,
  };
}

/**
 * The register_shop (+ open_ledger_page) transaction for the program admin to
 * sign in their own wallet. Built and simulated here; never signed here.
 */
export async function buildRegisterTransaction(id: string, adminWallet: string): Promise<BuiltTransaction & { steps: string[] }> {
  const shop = await shopById(id);
  if (shop.status !== "approved") throw new ApiError(409, "Approve the shop before registering it on-chain.");
  if (!ADDRESS_RE.test(shop.walletAddress)) throw new ApiError(409, "This shop has no settlement wallet.");
  const { pid, pda, programAdmin, onchain } = await readOnchain(shop);
  if (!programAdmin) throw new ApiError(409, "The program isn't initialised on this cluster yet. The deployer runs initialize first.");
  if (programAdmin !== adminWallet) {
    throw new ApiError(
      409,
      `Only the program admin (${programAdmin.slice(0, 4)}…${programAdmin.slice(-4)}) can register shops on-chain. Ask them to run register_shop and open_ledger_page with their own key, then tap Check on-chain.`,
    );
  }
  const admin = address(adminWallet);
  const instructions = [];
  const steps: string[] = [];
  if (!onchain) {
    instructions.push(
      await registerShopInstruction({
        programId: pid,
        admin,
        shopId: shopIdFromSlug(shop.slug),
        settlementWallet: address(shop.walletAddress),
        feeBps: SPLASH_FEE_BPS,
        isDemo: shop.isDemo,
      }),
    );
    steps.push("register_shop");
  } else if (onchain.settlementWallet !== shop.walletAddress) {
    throw new ApiError(409, "This shop is registered on-chain with a different wallet. Fix it with update_shop first.");
  }
  if (!onchain || onchain.ledgerPages === 0) {
    instructions.push(await openLedgerPageInstruction({ programId: pid, admin, shop: pda, page: 0 }));
    steps.push("open_ledger_page");
  }
  if (instructions.length === 0) throw new ApiError(409, "Already registered on-chain. Tap Check on-chain.");
  const built = await buildAndSimulate({ payer: admin, instructions });
  return { ...built, steps };
}

// ------------------------------------------------------------ review actions

const SHOP_CHANGED = "This shop changed since you opened it. Reload and check again.";

const ACTION_PAST: Record<AdminAction, string> = {
  approve: "approved",
  reject: "rejected",
  golive: "taken live",
  pause: "paused",
  delete: "deleted",
};

export async function act(
  id: string,
  action: AdminAction,
  adminWallet: string,
  opts: { reason?: string; settlementWallet?: string } = {},
): Promise<AdminShopDetail | { deleted: true }> {
  const shop = await shopById(id);
  const status = shop.status as ShopStatus;
  if (!allowedActions(status).includes(action)) throw new ApiError(409, `A ${status} shop can't be ${ACTION_PAST[action]}.`);
  const db = await getDb();

  if (action === "delete") {
    const [{ n }] = (await db.select({ n: count() }).from(orders).where(eq(orders.shopId, shop.id))) as [{ n: number }];
    if (Number(n) > 0) throw new ApiError(409, "This shop has orders, so it can't be deleted.");
    await db.transaction(async (tx) => {
      await tx.delete(menuItems).where(eq(menuItems.shopId, shop.id));
      const gone = await tx
        .delete(shops)
        .where(and(eq(shops.id, shop.id), inArray(shops.status, ["pending", "rejected"])))
        .returning({ id: shops.id });
      if (gone.length === 0) throw new ApiError(409, "Someone else changed this shop. Reload and try again.");
    });
    return { deleted: true };
  }

  const set: Partial<typeof shops.$inferInsert> = { status: nextStatus(status, action) };
  if (action === "approve") {
    if (!ADDRESS_RE.test(shop.walletAddress)) throw new ApiError(409, "This shop has no settlement wallet yet.");
    // Approve what the admin checked: the owner may have changed the wallet since the page loaded.
    if (!opts.settlementWallet) throw new ApiError(400, "Send the settlement wallet you checked.");
    if (opts.settlementWallet !== shop.walletAddress) throw new ApiError(409, SHOP_CHANGED);
    // Owners send their details first and the menu after; a shop with no menu can't be approved.
    const [{ n }] = (await db
      .select({ n: count() })
      .from(menuItems)
      .where(and(eq(menuItems.shopId, shop.id), eq(menuItems.active, true)))) as [{ n: number }];
    if (Number(n) === 0) throw new ApiError(409, "This shop has no menu yet. Wait for the owner to add it, or reject with a reason.");
    set.approvedBy = adminWallet;
  }
  if (action === "reject") {
    const r = rejectReasonSchema.safeParse(opts.reason ?? "");
    if (!r.success) throw new ApiError(400, r.error.issues[0]?.message ?? "Give the owner a reason.");
    set.rejectReason = r.data;
    set.rejectedAt = new Date();
  }
  if (action === "golive") {
    if (!ADDRESS_RE.test(shop.walletAddress)) throw new ApiError(409, "This shop has no settlement wallet yet.");
    const { pda, programAdmin, onchain, settleAccountExists } = await readOnchain(shop);
    const r = shopReadiness(onchain, readinessWant(shop, settleAccountExists));
    if (!programAdmin) throw new ApiError(409, "The program isn't initialised on this cluster yet.");
    if (!r.ready) throw new ApiError(409, r.problems.join(" "));
    set.onchainShop = pda;
  }
  // Compare-and-set on the status so two admins can't race each other, and
  // for approve on the wallet too, so a change since the check isn't approved.
  const updated = await db
    .update(shops)
    .set(set)
    .where(
      and(
        eq(shops.id, shop.id),
        eq(shops.status, status),
        action === "approve" ? eq(shops.walletAddress, shop.walletAddress) : undefined,
      ),
    )
    .returning({ id: shops.id });
  if (updated.length === 0) {
    throw new ApiError(409, action === "approve" ? SHOP_CHANGED : "Someone else changed this shop. Reload and try again.");
  }
  return detailForAdmin(shop.id);
}
