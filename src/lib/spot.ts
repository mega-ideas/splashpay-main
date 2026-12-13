// Spot: buying and selling a coin with USDC, through the user's own Jupiter
// swap. The money never leaves the wallet it started in - USDC goes out of
// the user's account and the coin lands in the user's account, in one
// transaction they sign. Splashz holds nothing and takes no fee here.
//
// The guards are the same shape as Convert (src/lib/convert.ts): a coin with
// thin liquidity is never offered, and Jupiter's quote has to agree with
// CoinGecko's price before a transaction is built. What differs is direction:
// Convert only ever sells into USDC, Spot goes both ways, so the checks are
// written in terms of "the token coming out" rather than "USDC".

import { RATE_SCALE } from "@/lib/money";

export type Side = "buy" | "sell";

/** DEX reserves on CoinGecko's on-chain data, in US dollars, to be tradable. */
export const SPOT_MIN_LIQUIDITY_USD = 250_000n;
/** Smallest trade: below RM 1 the network fee dominates and it is not worth signing. */
export const SPOT_MIN_SEN = 100n;
/**
 * Largest trade, matching the checkout cap (MAX_SWAP_SEN). This is a hackathon
 * build on mainnet: the cap is what stops a slip of the thumb costing real
 * money, and it is deliberately low.
 */
export const SPOT_MAX_SEN = 10_000n;
/** Spot crosses a volatile pair, so it tolerates more slippage than a stable convert. */
export const SPOT_SLIPPAGE_BPS = 150;
/** Jupiter's output may differ from CoinGecko's expectation by at most this much. */
export const SPOT_MAX_PRICE_GAP_BPS = 300;

export type SpotCheck = { ok: true } | { ok: false; why: "unpriced" | "illiquid" | "dust" | "too-big" };

/**
 * May this trade be offered at all? Checked before a quote is fetched and
 * again before a transaction is built, because the price moves in between.
 */
export function spotTradable(p: { liquidityUsd: bigint | null; valueSen: bigint | null }): SpotCheck {
  if (p.valueSen === null) return { ok: false, why: "unpriced" };
  if (p.liquidityUsd === null || p.liquidityUsd < SPOT_MIN_LIQUIDITY_USD) return { ok: false, why: "illiquid" };
  if (p.valueSen < SPOT_MIN_SEN) return { ok: false, why: "dust" };
  if (p.valueSen > SPOT_MAX_SEN) return { ok: false, why: "too-big" };
  return { ok: true };
}

/** The sentence shown when a trade is refused. Plain, and says what to do next. */
export function spotRefusal(why: Exclude<SpotCheck, { ok: true }>["why"]): string {
  switch (why) {
    case "unpriced":
      return "CoinGecko has no price for this coin, so Splashz won't trade it.";
    case "illiquid":
      return "This coin doesn't have enough trading for a fair price.";
    case "dust":
      return "That's less than RM 1, too little to be worth the network fee.";
    case "too-big":
      return "Spot is capped at RM 100 a trade while Splashz is in testing.";
  }
}

/**
 * Whole-token price (`myr`, 1e8 fixed point) to base units for a sum in sen.
 * The inverse of valueInSen below; integers throughout, never a float.
 */
export function senToCoinBase(sen: bigint, myrPerCoin: bigint, decimals: number): bigint {
  if (myrPerCoin <= 0n) return 0n;
  return (sen * RATE_SCALE * 10n ** BigInt(decimals)) / (myrPerCoin * 100n);
}

/** What `amountBase` of a coin priced at `myrPerCoin` is worth, in sen. */
export function valueInSen(amountBase: bigint, decimals: number, myrPerCoin: bigint): bigint {
  return (amountBase * myrPerCoin * 100n) / (10n ** BigInt(decimals) * RATE_SCALE);
}

/**
 * Does Jupiter's quote agree with CoinGecko's price? Unit-agnostic: both
 * sides are base units of whichever token is coming out, so the same check
 * covers a buy (coin out) and a sell (USDC out).
 *
 * A disagreement is not treated as Jupiter being wrong - it means the two
 * sources have drifted far enough apart that Splashz cannot promise the user
 * what they are about to get, so it refuses rather than guesses.
 */
export function spotQuoteAgrees(outBase: bigint, expectedBase: bigint): boolean {
  if (expectedBase <= 0n) return false;
  const diff = outBase > expectedBase ? outBase - expectedBase : expectedBase - outBase;
  return diff * 10_000n <= expectedBase * BigInt(SPOT_MAX_PRICE_GAP_BPS);
}

/**
 * After the simulated swap, the token being bought must actually have landed
 * in the user's own account, by at least the minimum Jupiter committed to.
 * This is the check that would catch a route sending the proceeds elsewhere.
 */
export function checkSpotChange(before: bigint, after: bigint, minOut: bigint, symbol: string): { ok: true } | { ok: false; reason: string } {
  if (after - before >= minOut) return { ok: true };
  return { ok: false, reason: `The test run didn't deliver the ${symbol} Jupiter quoted. Nothing was sent.` };
}
