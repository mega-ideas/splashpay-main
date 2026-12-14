import "server-only";
import { getFx, getSolanaTokenLiquidityUsd, getSolanaTokenMyr } from "@/server/coingecko";
import { deviationBps, formatRinggit, formatUnits, senToMyrcBase, senToUsdBase } from "@/lib/money";
import { payToken, settlementToken, type TokenInfo } from "@/lib/solana/tokens";
import { MYRC_PAR_RATE_MICRO, rateLine, rateMicroFromFixed, type PaySymbol } from "@/lib/orders/pay";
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
  /** Which "Checked before you pay" line it belongs to. */
  group: "price" | "liquidity";
}

export class PayTokenUnavailableError extends Error {}

/**
 * The token a bill is paid in.
 *
 * Wider than TokenInfo on purpose: the three tokens the app settles in are
 * a closed set, but what a person can pay WITH is open - anything they hold
 * that Jupiter can sell. Every TokenInfo satisfies this, so the existing
 * paths are unaffected, and the fields the money path actually needs
 * (`mint`, `decimals`, `tokenProgram`) are required rather than optional.
 */
export interface QuoteToken {
  symbol: string;
  mint: string;
  decimals: number;
  tokenProgram: string;
  name: string;
  peg: "USD" | "MYR";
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
  pay: { token: QuoteToken; estimateBase: string };
  /** RM per 1 pay token in millionths, as a string for JSON (MYRC: 1_000_000). */
  payRateMicro: string;
  swap: boolean;
  checks: Check[];
}

/**
 * Quote an RM bill paid in `paySymbol`. USDC is swapped to MYRC by Jupiter
 * (mainnet) or paid straight in on devnet; MYRC goes straight to the café at
 * par, with no swap. Throws PayTokenUnavailableError when the cluster has no
 * such token (devnet has no MYRC).
 */
export async function checkoutQuote(totalSen: number, paySymbol: PaySymbol = "USDC"): Promise<CheckoutQuote> {
  const cluster = publicConfig.cluster;
  const settle = settlementToken(cluster);
  const pay = payToken(cluster, paySymbol);
  if (!pay) throw new PayTokenUnavailableError(`${paySymbol} isn't available on ${cluster === "devnet" ? "devnet" : "this network"}.`);
  const swap = settle.mint !== pay.mint;
  const direct = pay.peg === "MYR";
  const fx = await getFx();

  const checks: Check[] = [];
  const age = Date.now() - fx.asOf.getTime();
  const fresh = age <= MAX_PRICE_AGE_MS;
  const rateMicro = direct ? MYRC_PAR_RATE_MICRO : rateMicroFromFixed(fx.myrPerUsdc);

  const payEstimate = direct ? senToMyrcBase(totalSen, pay.decimals) : senToUsdBase(totalSen, fx.myrPerUsdc, pay.decimals);
  const settleAmount = settle.peg === "MYR" ? senToMyrcBase(totalSen, settle.decimals) : payEstimate;

  if (direct) {
    // Paid in ringgit stablecoin at par: the shop's price is the amount.
    checks.push({
      ok: true,
      group: "price",
      label: "Price",
      detail: `Shop price matches: ${formatRinggit(totalSen)} = ${formatUnits(payEstimate, pay.decimals, 2)} ${pay.symbol}`,
    });
  } else {
    checks.push({
      ok: fresh,
      group: "price",
      label: "Price",
      detail: fx.stale ? `Last good CoinGecko price, ${Math.round(age / 1000)} s old` : `Rate: ${rateLine(pay.symbol, rateMicro)}`,
    });
    checks.push({
      ok: fx.usdcPegBps <= PEG_TOLERANCE_BPS,
      group: "price",
      label: "USDC peg",
      detail: `${(fx.usdcPegBps / 100).toFixed(2)}% from US$1`,
    });
  }

  if (settle.peg === "MYR") {
    const needsLiquidity = swap;
    const [peg, liq] = await Promise.all([
      getSolanaTokenMyr(settle.mint),
      needsLiquidity ? getSolanaTokenLiquidityUsd(settle.mint) : Promise.resolve(null),
    ]);
    checks.push({
      ok: peg.pegBps !== null && peg.pegBps <= PEG_TOLERANCE_BPS && (!direct || fresh),
      group: "price",
      label: "MYRC peg",
      detail: peg.pegBps === null ? "No CoinGecko price for MYRC" : `${(peg.pegBps / 100).toFixed(2)}% from RM 1`,
    });
    if (liq) {
      const orderUsd = payEstimate / 1_000_000n + 1n;
      checks.push({
        ok: liq.usd !== null && liq.usd >= orderUsd * LIQUIDITY_MULTIPLE,
        group: "liquidity",
        label: "Liquidity",
        detail: liq.usd === null ? "Pool depth unavailable" : `Enough MYRC liquidity for this swap (US$${liq.usd.toLocaleString("en-US")} in pools)`,
      });
      checks.push({
        ok: totalSen <= MAX_SWAP_SEN,
        group: "liquidity",
        label: "Order size",
        detail: totalSen <= MAX_SWAP_SEN ? "Within the RM 100 swap limit" : "Over the RM 100 swap limit",
      });
    }
  }
  if (!swap) checks.push({ ok: true, group: "liquidity", label: "Swap", detail: "No swap needed" });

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
    payRateMicro: rateMicro.toString(),
    swap,
    checks,
  };
}

/** Jupiter's price must agree with CoinGecko's within this many bps. */
export const MAX_ROUTE_DEVIATION_BPS = 200;

export function routeAgrees(jupiterIn: bigint, coingeckoEstimate: bigint): boolean {
  return deviationBps(jupiterIn, coingeckoEstimate) <= MAX_ROUTE_DEVIATION_BPS;
}

/**
 * Quote the bill paid in a token the app doesn't settle in - whatever the
 * person happens to hold, bridged in or received.
 *
 * The honest part of "pay with anything": CoinGecko prices the token, and
 * Jupiter would sell it for the café's settlement token in the same
 * transaction, so the café still receives exactly what it priced in. The
 * checks from /api/token-check come along, because the moment to tell
 * someone a token can't be sold is before they try to spend it, not after.
 */
export async function heldTokenQuote(
  totalSen: number,
  held: { mint: string; symbol: string | null; decimals: number; priceUsd: number | null; tokenProgram: string },
): Promise<CheckoutQuote> {
  const cluster = publicConfig.cluster;
  const settle = settlementToken(cluster);
  const fx = await getFx();
  const symbol = held.symbol ?? "this token";

  const checks: Check[] = [];
  const age = Date.now() - fx.asOf.getTime();
  const fresh = age <= MAX_PRICE_AGE_MS;

  // RM per token in millionths, via the token's US price and the FX rate.
  const rateMicro =
    held.priceUsd && held.priceUsd > 0
      ? (BigInt(Math.round(held.priceUsd * 1e8)) * fx.myrPerUsdc) / 100_000_000n / 100n
      : 0n;

  // How many base units cover the bill, rounded up: never short the café.
  const scale = 10n ** BigInt(held.decimals);
  const payEstimate = rateMicro > 0n ? (BigInt(totalSen) * 10_000n * scale + rateMicro - 1n) / rateMicro : 0n;
  const settleAmount = settle.peg === "MYR" ? senToMyrcBase(totalSen, settle.decimals) : senToUsdBase(totalSen, fx.myrPerUsdc, settle.decimals);

  checks.push({
    ok: rateMicro > 0n && fresh,
    group: "price",
    label: "Price",
    detail:
      rateMicro === 0n
        ? `CoinGecko has no price for ${symbol}`
        : `Rate: ${rateLine(symbol, rateMicro)}`,
  });
  checks.push({
    ok: totalSen <= MAX_SWAP_SEN,
    group: "liquidity",
    label: "Order size",
    detail: totalSen <= MAX_SWAP_SEN ? "Within the RM 100 swap limit" : "Over the RM 100 swap limit",
  });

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
    pay: {
      token: {
        symbol,
        mint: held.mint,
        decimals: held.decimals,
        tokenProgram: held.tokenProgram,
        name: held.symbol ?? "Held token",
        // Priced in dollars, which is what CoinGecko gives for an arbitrary
        // mint; the ringgit figure is that price through the FX rate.
        peg: "USD",
      },
      estimateBase: payEstimate.toString(),
    },
    payRateMicro: rateMicro.toString(),
    swap: true,
    checks,
  };
}
