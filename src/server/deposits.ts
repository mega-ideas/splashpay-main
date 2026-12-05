import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { address, signature as toSignature } from "@solana/kit";
import { getDb } from "@/server/db";
import { deposits, linkedWallets, orders, transfers, users } from "@/server/db/schema";
import { ApiError } from "@/server/errors";
import { withRpc } from "@/server/solana";
import { getFx } from "@/server/coingecko";
import { valueSen } from "@/server/spend";
import { screenAddresses } from "@/server/screening";
import { tokenAccountAmount } from "@/server/tx";
import { ensureUser } from "@/server/wallet-auth";
import { associatedTokenAddress } from "@/lib/solana/splash-pay";
import { publicConfig } from "@/lib/config";
import { tokenByMint, tokensFor, type TokenInfo } from "@/lib/solana/tokens";
import { incomingTransfers, signersOf, type ParsedTransaction } from "@/lib/deposits/parse";
import {
  checkSpendable,
  depositState,
  isSourceKind,
  shouldScreen,
  type Declarable,
  type DepositState,
  type ScreeningStatus,
  type SourceKind,
} from "@/lib/deposits/status";

// Deposit detection (spec 5.3, D19). Money sent to a Splash wallet lands in
// that wallet straight away; Splash only decides whether its own flows will
// use it. We read the user's token accounts, record each incoming transfer,
// screen where it came from, and hold it back from Send, Cash out, Earn,
// café payments and Convert until it's clear and its source is known.

const SIGS_PER_ACCOUNT = 20;
const SCAN_EVERY_MS = 15_000;

const lastScan = new Map<string, number>();
/** Signatures we've read and found not to be deposits, so we don't fetch them again. */
const notDeposits = new Set<string>();

function remember(sig: string) {
  if (notDeposits.size > 5_000) notDeposits.clear();
  notDeposits.add(sig);
}

async function userFor(owner: string) {
  const db = await getDb();
  const rows = await db.select().from(users).where(eq(users.walletAddress, owner)).limit(1);
  return rows[0] ?? null;
}

/** The kind of source for a deposit, when Splash already knows the sending wallet. */
async function knownSource(userId: string, owner: string, source: string | null): Promise<SourceKind | null> {
  if (!source || source === owner) return null;
  const db = await getDb();
  const linked = await db
    .select({ id: linkedWallets.id })
    .from(linkedWallets)
    .where(and(eq(linkedWallets.userId, userId), eq(linkedWallets.address, source)))
    .limit(1);
  if (linked[0]) return "linked";
  const splash = await db.select({ id: users.id }).from(users).where(eq(users.walletAddress, source)).limit(1);
  if (splash[0]) return "splash_user";
  // The user said before that this address is their exchange: remember it.
  const declared = await db
    .select({ kind: deposits.sourceKind })
    .from(deposits)
    .where(and(eq(deposits.userId, userId), eq(deposits.sourceAddress, source)))
    .orderBy(desc(deposits.createdAt))
    .limit(5);
  const kind = declared.find((d) => d.kind?.startsWith("exchange:"))?.kind;
  return isSourceKind(kind) ? kind : null;
}

async function fetchParsed(sig: string): Promise<ParsedTransaction | null> {
  const tx = await withRpc((rpc) =>
    rpc.getTransaction(toSignature(sig), { encoding: "jsonParsed", commitment: "confirmed", maxSupportedTransactionVersion: 0 }).send(),
  );
  return (tx as unknown as ParsedTransaction | null) ?? null;
}

/** Token accounts to watch: the owner's account for each allowlisted token, plus any extra (Convert). */
async function watchedAccounts(owner: string, extra: string[]): Promise<string[]> {
  const atas = await Promise.all(
    tokensFor(publicConfig.cluster).map((t) => associatedTokenAddress(address(owner), address(t.mint), address(t.tokenProgram))),
  );
  return [...new Set([...atas.map(String), ...extra])];
}

/**
 * Look for new incoming transfers to `owner` and record them. Throttled per
 * wallet unless `force` (the Helius webhook). Returns how many were new.
 */
export async function scanDeposits(owner: string, opts: { force?: boolean; extraAccounts?: string[] } = {}): Promise<number> {
  const now = Date.now();
  if (!opts.force && !opts.extraAccounts?.length && now - (lastScan.get(owner) ?? 0) < SCAN_EVERY_MS) return 0;
  lastScan.set(owner, now);
  if (lastScan.size > 10_000) lastScan.clear();

  const db = await getDb();
  const accounts = await watchedAccounts(owner, opts.extraAccounts ?? []);
  const candidates: string[] = [];
  for (const acct of accounts) {
    const sigs = await withRpc((rpc) => rpc.getSignaturesForAddress(address(acct), { limit: SIGS_PER_ACCOUNT, commitment: "confirmed" }).send());
    for (const s of sigs) if (!s.err && !notDeposits.has(s.signature)) candidates.push(s.signature);
  }
  const unique = [...new Set(candidates)];
  if (unique.length === 0) return 0;

  // Skip what we already know: recorded deposits, café payments, Splash sends.
  const [seenDeposits, seenOrders, seenSends] = await Promise.all([
    db.select({ sig: deposits.txSig }).from(deposits).where(inArray(deposits.txSig, unique)),
    db.select({ sig: orders.txSig }).from(orders).where(inArray(orders.txSig, unique)),
    db.select({ sig: transfers.txSig }).from(transfers).where(inArray(transfers.txSig, unique)),
  ]);
  const skip = new Set([...seenDeposits, ...seenOrders, ...seenSends].map((r) => r.sig).filter(Boolean) as string[]);
  // Café takings are order payments the shop didn't sign; they're settled by order, not screened here.
  const fresh = unique.filter((s) => !skip.has(s));

  let user = await userFor(owner);
  let added = 0;
  for (const sig of fresh) {
    const tx = await fetchParsed(sig);
    if (!tx) continue; // not visible yet; try next scan
    const incoming = incomingTransfers(tx, owner);
    if (incoming.length === 0) {
      remember(sig);
      continue;
    }
    user ??= await ensureUser(owner);
    const feePayer = signersOf(tx)[0] ?? null;
    for (const inc of incoming) {
      const source = inc.source ?? feePayer;
      const sourceKind = await knownSource(user.id, owner, source);
      const res = await db
        .insert(deposits)
        .values({
          id: `dep_${randomUUID().replace(/-/g, "").slice(0, 20)}`,
          userId: user.id,
          txSig: sig,
          mint: inc.mint,
          amountBase: inc.amountBase,
          sourceAddress: source,
          sourceKind,
          screeningStatus: "checking",
        })
        .onConflictDoNothing()
        .returning({ id: deposits.id });
      added += res.length;
    }
  }
  if (user) await screenPending(user.id);
  return added;
}

/** Ask the screening list about deposits that are due a (re)check. */
export async function screenPending(userId: string): Promise<void> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(deposits)
    .where(and(eq(deposits.userId, userId), inArray(deposits.screeningStatus, ["checking", "error"])))
    .limit(50);
  for (const d of rows) {
    if (!shouldScreen({ screening: d.screeningStatus, screenedAt: d.screenedAt, createdAt: d.createdAt })) continue;
    const result = await screenAddresses([d.sourceAddress]);
    await db.update(deposits).set({ screeningStatus: result, screenedAt: new Date() }).where(eq(deposits.id, d.id));
  }
}

export interface DepositView {
  id: string;
  txSig: string;
  mint: string;
  symbol: string;
  decimals: number;
  amountBase: string;
  sen: string | null;
  /** Last 4 of the sending wallet, never the full address. */
  from: string | null;
  sourceKind: SourceKind | null;
  screening: ScreeningStatus;
  state: DepositState;
  needsSource: boolean;
  at: string;
}

export async function listDeposits(owner: string, limit = 20): Promise<DepositView[]> {
  const user = await userFor(owner);
  if (!user) return [];
  const db = await getDb();
  const rows = await db.select().from(deposits).where(eq(deposits.userId, user.id)).orderBy(desc(deposits.createdAt)).limit(limit);
  const fx = await getFx().catch(() => null);
  return rows.map((d) => {
    const token = tokenByMint(publicConfig.cluster, d.mint);
    const s = depositState({ screening: d.screeningStatus, sourceKind: d.sourceKind, createdAt: d.createdAt });
    return {
      id: d.id,
      txSig: d.txSig,
      mint: d.mint,
      symbol: token?.symbol ?? "token",
      decimals: token?.decimals ?? 0,
      amountBase: d.amountBase.toString(),
      sen: token && fx ? valueSen(token, d.amountBase, fx).toString() : null,
      from: d.sourceAddress ? d.sourceAddress.slice(-4) : null,
      sourceKind: isSourceKind(d.sourceKind) ? d.sourceKind : null,
      screening: d.screeningStatus,
      state: s.state,
      needsSource: s.needsSource,
      at: d.createdAt.toISOString(),
    };
  });
}

/** "Where did this come from?" for a deposit from an address Splash doesn't know. */
export async function declareSource(wallet: string, depositId: string, kind: Declarable): Promise<void> {
  const user = await userFor(wallet);
  if (!user) throw new ApiError(404, "No deposits for this wallet yet.");
  const db = await getDb();
  const rows = await db
    .select()
    .from(deposits)
    .where(and(eq(deposits.id, depositId), eq(deposits.userId, user.id)))
    .limit(1);
  const d = rows[0];
  if (!d) throw new ApiError(404, "We couldn't find that deposit.");
  if (d.screeningStatus === "flagged") throw new ApiError(409, "Splash can't accept this deposit. It's still in your wallet.");
  if (d.sourceKind) return;
  await db
    .update(deposits)
    .set({ sourceKind: kind })
    .where(and(eq(deposits.id, d.id), isNull(deposits.sourceKind)));
}

/** Total of a token held back from Splash flows for this wallet, and the flagged part. */
export async function heldBack(owner: string, mint: string): Promise<{ total: bigint; rejected: bigint }> {
  const user = await userFor(owner);
  if (!user) return { total: 0n, rejected: 0n };
  const db = await getDb();
  const rows = await db
    .select()
    .from(deposits)
    .where(and(eq(deposits.userId, user.id), eq(deposits.mint, mint)));
  let total = 0n;
  let rejected = 0n;
  for (const d of rows) {
    const { state } = depositState({ screening: d.screeningStatus, sourceKind: d.sourceKind, createdAt: d.createdAt });
    if (state === "ready") continue;
    total += d.amountBase;
    if (state === "rejected") rejected += d.amountBase;
  }
  return { total, rejected };
}

/**
 * Refuse to build a Splash flow that would spend deposits that aren't usable
 * yet. Looks for new deposits first so money that just arrived is counted.
 */
export async function assertSpendable(owner: string, token: Pick<TokenInfo, "mint" | "tokenProgram">, amountBase: bigint): Promise<void> {
  await scanDeposits(owner).catch(() => 0);
  const held = await heldBack(owner, token.mint);
  if (held.total === 0n) return;
  const ata = await associatedTokenAddress(address(owner), address(token.mint), address(token.tokenProgram));
  const info = await withRpc((rpc) => rpc.getAccountInfo(ata, { encoding: "base64", commitment: "confirmed" }).send());
  const balance = tokenAccountAmount(info.value ? info.value.data[0] : null) ?? 0n;
  const check = checkSpendable(balance, held, amountBase);
  if (!check.ok) throw new ApiError(409, check.reason);
}

/** Wallets of Splash users among `addresses` (for the webhook). */
export async function splashWalletsAmong(addresses: string[]): Promise<string[]> {
  if (addresses.length === 0) return [];
  const db = await getDb();
  const rows = await db.select({ w: users.walletAddress }).from(users).where(inArray(users.walletAddress, addresses.slice(0, 200)));
  return rows.map((r) => r.w!).filter(Boolean);
}

/** For tests. */
export function __resetDepositScan() {
  lastScan.clear();
  notDeposits.clear();
}
