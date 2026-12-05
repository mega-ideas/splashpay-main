import "server-only";
import { and, eq, gte } from "drizzle-orm";
import { getDb } from "@/server/db";
import { orders, transfers } from "@/server/db/schema";
import { getFx, type FxSnapshot } from "@/server/coingecko";
import { ApiError } from "@/server/errors";
import { publicConfig } from "@/lib/config";
import { checkDailyCap, dailyCapSen, startOfMytDay } from "@/lib/limits";
import { senToMyrcBase, senToUsdBase, usdBaseToSen } from "@/lib/money";
import { tokenByMint, type TokenInfo } from "@/lib/solana/tokens";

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

/** What this wallet has spent through Splash today (café payments, sends, cash-outs). */
export async function spentTodaySen(wallet: string, fx: FxSnapshot): Promise<bigint> {
  const db = await getDb();
  const since = startOfMytDay();
  const paid = await db
    .select({ sen: orders.totalMyrSen })
    .from(orders)
    .where(and(eq(orders.payer, wallet), eq(orders.status, "paid"), gte(orders.paidAt, since)));
  const sent = await db
    .select({ mint: transfers.mint, base: transfers.amountBase })
    .from(transfers)
    .where(and(eq(transfers.fromUser, wallet), gte(transfers.createdAt, since)));
  let total = paid.reduce((t, r) => t + BigInt(r.sen), 0n);
  for (const r of sent) {
    const token = tokenByMint(publicConfig.cluster, r.mint);
    if (token) total += valueSen(token, r.base, fx);
  }
  return total;
}

/** Throw a 403 with the "Verify once" message when this would pass today's limit. */
export async function enforceDailyCap(wallet: string, amountSen: bigint, fx?: FxSnapshot): Promise<void> {
  const snapshot = fx ?? (await getFx());
  const spent = await spentTodaySen(wallet, snapshot);
  const check = checkDailyCap(spent, amountSen, dailyCapSen(publicConfig.cluster));
  if (!check.ok) throw new ApiError(403, check.reason);
}
