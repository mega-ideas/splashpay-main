import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { demoAccounts, demoPositions } from "@/server/db/schema";
import { ensureUser } from "@/server/wallet-auth";
import { DEMO_START_SEN, DemoTradeError, type Fill, type Position, buy, pnl, sell } from "@/lib/trade/demo";

/**
 * The practice account's store (16 Dec 2026).
 *
 * It holds no real money and touches no chain. Prices come from the same
 * CoinGecko call the Market screen reads, so what a practice trade fills at is
 * the price the user was looking at - the one thing a practice account has to
 * get right if it is to teach anything.
 */

export interface DemoHolding {
  coinId: string;
  symbol: string;
  units: bigint;
  costSen: bigint;
}

export interface DemoAccount {
  cashSen: bigint;
  holdings: DemoHolding[];
}

/** The account, opened with its starting balance the first time it is read. */
export async function demoAccount(wallet: string): Promise<DemoAccount> {
  const user = await ensureUser(wallet);
  const db = await getDb();
  const rows = await db.select().from(demoAccounts).where(eq(demoAccounts.userId, user.id)).limit(1);
  let cashSen = rows[0]?.cashSen;
  if (cashSen === undefined) {
    await db.insert(demoAccounts).values({ userId: user.id, cashSen: DEMO_START_SEN }).onConflictDoNothing();
    cashSen = DEMO_START_SEN;
  }
  const held = await db.select().from(demoPositions).where(eq(demoPositions.userId, user.id));
  return {
    cashSen,
    holdings: held
      .filter((h) => h.units > 0n)
      .map((h) => ({ coinId: h.coinId, symbol: h.symbol, units: h.units, costSen: h.costSen })),
  };
}

/**
 * Fill a practice trade and write the result.
 *
 * Cash and the position move together: the fill is computed first, and only a
 * fill that the pure arithmetic accepted is written, so a refusal leaves the
 * account exactly as it was.
 */
export async function demoTrade(opts: {
  wallet: string;
  coinId: string;
  symbol: string;
  side: "buy" | "sell";
  /** Sen to spend on a buy. */
  spendSen?: bigint;
  /** Units to sell, or "all". */
  units?: bigint | "all";
  priceSen: bigint;
}): Promise<{ fill: Fill; account: DemoAccount }> {
  const user = await ensureUser(opts.wallet);
  const db = await getDb();
  const account = await demoAccount(opts.wallet);
  const existing = account.holdings.find((h) => h.coinId === opts.coinId);
  const position: Position = existing ? { units: existing.units, costSen: existing.costSen } : { units: 0n, costSen: 0n };

  const fill =
    opts.side === "buy"
      ? buy(position, account.cashSen, opts.spendSen ?? 0n, opts.priceSen)
      : sell(position, account.cashSen, opts.units === "all" ? position.units : (opts.units ?? 0n), opts.priceSen);

  await db.update(demoAccounts).set({ cashSen: fill.cashSen }).where(eq(demoAccounts.userId, user.id));
  if (existing) {
    await db
      .update(demoPositions)
      .set({ units: fill.position.units, costSen: fill.position.costSen, updatedAt: new Date() })
      .where(and(eq(demoPositions.userId, user.id), eq(demoPositions.coinId, opts.coinId)));
  } else {
    await db.insert(demoPositions).values({
      id: `dpo_${randomUUID().replace(/-/g, "").slice(0, 20)}`,
      userId: user.id,
      coinId: opts.coinId,
      symbol: opts.symbol,
      units: fill.position.units,
      costSen: fill.position.costSen,
    });
  }
  return { fill, account: await demoAccount(opts.wallet) };
}

/** What a holding is worth now, for the screen. */
export function holdingValue(h: DemoHolding, priceSen: bigint) {
  return pnl({ units: h.units, costSen: h.costSen }, priceSen);
}

export { DemoTradeError };
