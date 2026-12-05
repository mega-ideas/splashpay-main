// "Convert to USDC?" for other tokens that arrive (spec 5.3, D18). Only
// tokens with real liquidity are offered; unknown or thin ones are hidden,
// never offered for a swap. MYRC, USDC and USDT stay as they are.

/** DEX reserves on CoinGecko's on-chain data must be at least this many US dollars. */
export const MIN_LIQUIDITY_USD = 250_000n;
/** Don't offer dust: the holding must be worth at least RM 1. */
export const MIN_VALUE_SEN = 100n;
export const CONVERT_SLIPPAGE_BPS = 100;
/** Jupiter's USDC out may differ from CoinGecko's value by at most this much. */
export const MAX_PRICE_GAP_BPS = 300;

export type OfferCheck = { ok: true } | { ok: false; why: "illiquid" | "dust" | "unpriced" };

export function convertOffer(p: { liquidityUsd: bigint | null; valueSen: bigint | null }): OfferCheck {
  if (p.valueSen === null) return { ok: false, why: "unpriced" };
  if (p.liquidityUsd === null || p.liquidityUsd < MIN_LIQUIDITY_USD) return { ok: false, why: "illiquid" };
  if (p.valueSen < MIN_VALUE_SEN) return { ok: false, why: "dust" };
  return { ok: true };
}

/** Does Jupiter's quote (USDC out) agree with CoinGecko's value of the same tokens? */
export function quoteAgrees(outUsdcBase: bigint, expectedUsdcBase: bigint): boolean {
  if (expectedUsdcBase <= 0n) return false;
  const diff = outUsdcBase > expectedUsdcBase ? outUsdcBase - expectedUsdcBase : expectedUsdcBase - outUsdcBase;
  return diff * 10_000n <= expectedUsdcBase * BigInt(MAX_PRICE_GAP_BPS);
}

/** The token-amount check after a simulated convert: USDC must rise by at least the minimum out. */
export function checkConvertChange(beforeUsdc: bigint, afterUsdc: bigint, minOut: bigint): { ok: true } | { ok: false; reason: string } {
  if (afterUsdc - beforeUsdc >= minOut) return { ok: true };
  return { ok: false, reason: "The test run didn't deliver the USDC Jupiter quoted. Nothing was sent." };
}
