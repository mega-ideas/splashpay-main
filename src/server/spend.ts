import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, gte, isNull, sql } from "drizzle-orm";
import { getDb, type DB } from "@/server/db";
import { orders, spendHolds, transfers } from "@/server/db/schema";
import { getFx, type FxSnapshot } from "@/server/coingecko";
import { ApiError } from "@/server/errors";
import { publicConfig } from "@/lib/config";
import { checkDailyCap, dailyCapSen, endOfMytDay, startOfMytDay } from "@/lib/limits";
import { senToMyrcBase, senToUsdBase, usdBaseToSen } from "@/lib/money";
import { tokenByMint, type TokenInfo } from "@/lib/solana/tokens";

// The per-wallet daily limit. Splashz is non-custodial, so this can't stop
// someone who signs transactions outside the app; it keeps the app's own
// flows (and parallel taps) under the limit. An amount is held when a payment
// is built, so two builds at once can't each pass, and the hold goes when the
// payment is recorded (then the order or transfer counts) or runs out.

/** How long a send or cash-out build holds its amount: longer than a blockhash lives. */
export const SEND_HOLD_MS = 3 * 60_000;

export type HoldKind = (typeof spendHolds.$inferInsert)["kind"];

/** RM value of a token amount, in sen (MYRC at par, USD coins at CoinGecko's rate). */
export function valueSen(token: TokenInfo, base: bigint, fx: FxSnapshot): bigint {
  if (token.peg === "MYR") return base / (senToMyrcBase(1, token.decimals) || 1n);
  return usdBaseToSen(base, token.symbol === "USDT" ? fx.myrPerUsdt : fx.myrPerUsdc, token.decimals);
}

/** Token base units worth `sen` (rounds up for USD coins). */
export function senToTokenBase(token: TokenInfo, sen: bigint, fx: FxSnapshot): bigint {
  if (token.peg === "MYR") return senToMyrcBase(sen, token.decimals);
  return senToUsdBase(sen, token.symbol === "USDT" ? fx.myrPerUsdt : fx.myrPerUsdc, token.decimals);
}

type Reader = Pick<DB, "select">;

async function spentWith(q: Reader, wallet: string, fx: FxSnapshot, now: Date): Promise<bigint> {
  const since = startOfMytDay(now);
  const paid = await q
    .select({ sen: orders.totalMyrSen })
    .from(orders)
    .where(and(eq(orders.payer, wallet), eq(orders.status, "paid"), gte(orders.paidAt, since)));
  const sent = await q
    .select({ mint: transfers.mint, base: transfers.amountBase })
    .from(transfers)
    .where(and(eq(transfers.fromUser, wallet), gte(transfers.createdAt, since)));
  const held = await q
    .select({ sen: spendHolds.amountSen })
    .from(spendHolds)
    .where(and(eq(spendHolds.wallet, wallet), gte(spendHolds.createdAt, since), gt(spendHolds.expiresAt, now)));
  let total = paid.reduce((t, r) => t + BigInt(r.sen), 0n);
  for (const r of sent) {
    const token = tokenByMint(publicConfig.cluster, r.mint);
    if (token) total += valueSen(token, r.base, fx);
  }
  for (const r of held) total += r.sen;
  return total;
}

/** What this wallet has spent or set aside through Splashz today (café payments, sends, cash-outs, Earn). */
export async function spentTodaySen(wallet: string, fx: FxSnapshot, now = new Date()): Promise<bigint> {
  return spentWith(await getDb(), wallet, fx, now);
}

/**
 * Check today's limit and hold `amountSen` against it, in one step per
 * wallet (a transaction-scoped advisory lock), so parallel builds queue up.
 * Throws a 403 with the "Verify once" message when it would pass the limit.
 * Returns the hold's id.
 */
export async function reserveDailyCap(input: {
  wallet: string;
  amountSen: bigint;
  kind: HoldKind;
  expiresAt: Date;
  /** The hold's id: the order id for café orders, so paying it releases the hold. */
  id?: string;
  fx?: FxSnapshot;
}): Promise<string> {
  const fx = input.fx ?? (await getFx());
  const id = input.id ?? `hold_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`spend:${input.wallet}`}))`);
    const now = new Date();
    const spent = await spentWith(tx, input.wallet, fx, now);
    const check = checkDailyCap(spent, input.amountSen, dailyCapSen(publicConfig.cluster));
    if (!check.ok) throw new ApiError(403, check.reason);
    await tx.insert(spendHolds).values({ id, wallet: input.wallet, kind: input.kind, amountSen: input.amountSen, expiresAt: input.expiresAt });
  });
  return id;
}

/** Drop a hold by id (an order was paid or closed). */
export async function releaseHold(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(spendHolds).where(eq(spendHolds.id, id));
}

/**
 * The user closed the approve sheet without signing: give the amount back to
 * today's limit. Only this wallet's own hold, and only while nothing has been
 * recorded against it. Anything that lands later still counts once recorded.
 */
export async function releaseOwnHold(wallet: string, id: string): Promise<void> {
  const db = await getDb();
  await db.delete(spendHolds).where(and(eq(spendHolds.id, id), eq(spendHolds.wallet, wallet), isNull(spendHolds.txSig)));
}

/**
 * A send or cash-out was recorded (it now counts as a transfer): drop the
 * oldest live hold of that kind for the wallet. If the user built twice and
 * sent once, the other hold runs out on its own.
 */
export async function releaseOldestHold(wallet: string, kind: HoldKind): Promise<void> {
  const db = await getDb();
  const [oldest] = await db
    .select({ id: spendHolds.id })
    .from(spendHolds)
    .where(and(eq(spendHolds.wallet, wallet), eq(spendHolds.kind, kind), isNull(spendHolds.txSig), gt(spendHolds.expiresAt, new Date())))
    .orderBy(asc(spendHolds.createdAt))
    .limit(1);
  if (oldest) await releaseHold(oldest.id);
}

/**
 * An Earn deposit landed: nothing else records it, so its hold stays until
 * the end of the Malaysia day. One per transaction (the signature is unique).
 * Returns false when this transaction was already counted.
 */
export async function keepHoldForDay(input: { wallet: string; amountSen: bigint; txSig: string }): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .insert(spendHolds)
    .values({
      id: `hold_${randomUUID().replace(/-/g, "").slice(0, 20)}`,
      wallet: input.wallet,
      kind: "earn",
      amountSen: input.amountSen,
      expiresAt: endOfMytDay(),
      txSig: input.txSig,
    })
    .onConflictDoNothing()
    .returning({ id: spendHolds.id });
  if (rows.length === 0) return false;
  await releaseOldestHold(input.wallet, "earn");
  return true;
}
