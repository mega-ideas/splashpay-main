import "server-only";
import { getFx, getSolanaTokenLiquidityUsd, getSolanaTokenMyr } from "@/server/coingecko";
import { deviationBps, senToMyrcBase, senToUsdBase } from "@/lib/money";
import { payToken, settlementToken, type TokenInfo } from "@/lib/solana/tokens";
import { publicConfig } from "@/lib/config";

// The checkout quote (spec 5.1 step 3): CoinGecko prices the RM bill, checks
// the stablecoin pegs (±1%) and MYRC pool liquidity. Any failed check blocks
// the Pay button with the reason; nothing is guessed.

export const PEG_TOLERANCE_BPS = 100;
export const MAX_PRICE_AGE_MS = 5 * 60_000;
/** MYRC liquidity is thin: keep swaps under RM 100 (spec 2). */
export const MAX_SWAP_SEN = 10_000;
/** Pools must hold at least this many times the order's USD value. */
export const LIQUIDITY_MULTIPLE = 50n;

export interface Check {
  ok: boolean;
  label: string;
  detail: string;
}

export interface CheckoutQuote {
  ok: boolean;
  reason?: string;
  totalSen: number;
  /** MYR per USDC, fixed point 1e8, as a string for JSON. */
  myrPerUsdc: string;
  source: "CoinGecko";
  asOf: string;
  stale: boolean;
  settle: { token: TokenInfo; amountBase: string };
  pay: { token: TokenInfo; estimateBase: string };
  swap: boolean;
  checks: Check[];
}

export async function checkoutQuote(totalSen: number): Promise<CheckoutQuote> {
  const cluster = publicConfig.cluster;
  const settle = settlementToken(cluster);
  const pay = payToken(cluster);
  const swap = settle.mint !== pay.mint;
  const fx = await getFx();

  const checks: Check[] = [];
  const age = Date.now() - fx.asOf.getTime();
  checks.push({
    ok: age <= MAX_PRICE_AGE_MS,
    label: "Price",
    detail: fx.stale ? `Last good CoinGecko price, ${Math.round(age / 1000)} s old` : "Live CoinGecko price",
  });
  checks.push({
    ok: fx.usdcPegBps <= PEG_TOLERANCE_BPS,
    label: "USDC peg",
    detail: `${(fx.usdcPegBps / 100).toFixed(2)}% from US$1`,
  });

  const payEstimate = senToUsdBase(totalSen, fx.myrPerUsdc, pay.decimals);
  const settleAmount = swap ? senToMyrcBase(totalSen, settle.decimals) : payEstimate;

  if (swap) {
    const [peg, liq] = await Promise.all([getSolanaTokenMyr(settle.mint), getSolanaTokenLiquidityUsd(settle.mint)]);
    checks.push({
      ok: peg.pegBps !== null && peg.pegBps <= PEG_TOLERANCE_BPS,
      label: "MYRC peg",
      detail: peg.pegBps === null ? "No CoinGecko price for MYRC" : `${(peg.pegBps / 100).toFixed(2)}% from RM 1`,
    });
    const orderUsd = payEstimate / 1_000_000n + 1n;
    checks.push({
      ok: liq.usd !== null && liq.usd >= orderUsd * LIQUIDITY_MULTIPLE,
      label: "Liquidity",
      detail: liq.usd === null ? "Pool depth unavailable" : `US$${liq.usd.toLocaleString("en-US")} in MYRC pools`,
    });
    checks.push({
      ok: totalSen <= MAX_SWAP_SEN,
      label: "Order size",
      detail: totalSen <= MAX_SWAP_SEN ? "Within the RM 100 swap limit" : "Over the RM 100 swap limit",
    });
  }

  const failed = checks.find((c) => !c.ok);
  return {
    ok: !failed,
    reason: failed ? `${failed.label}: ${failed.detail}` : undefined,
    totalSen,
    myrPerUsdc: fx.myrPerUsdc.toString(),
    source: "CoinGecko",
    asOf: fx.asOf.toISOString(),
    stale: fx.stale,
    settle: { token: settle, amountBase: settleAmount.toString() },
    pay: { token: pay, estimateBase: payEstimate.toString() },
    swap,
    checks,
  };
}

/** Jupiter's price must agree with CoinGecko's within this many bps. */
export const MAX_ROUTE_DEVIATION_BPS = 200;

export function routeAgrees(jupiterIn: bigint, coingeckoEstimate: bigint): boolean {
  return deviationBps(jupiterIn, coingeckoEstimate) <= MAX_ROUTE_DEVIATION_BPS;
}
