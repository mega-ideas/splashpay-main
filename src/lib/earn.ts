// Pure Earn helpers: rates and the balance-change check on the simulation.

/** 325 -> "3.25%". Jupiter reports rates in basis points a year. */
export function formatBps(bps: number): string {
  return `${(bps / 100).toFixed(2)}%`;
}

/** Mean of the last 30 days of DeFiLlama APY points (percent), as bps. */
export function mean30dBps(points: Array<{ timestamp: string; apy: number | null }>, now = Date.now()): number | null {
  const since = now - 30 * 86_400_000;
  const vals = points
    .filter((p) => typeof p.apy === "number" && Number.isFinite(p.apy) && Date.parse(p.timestamp) >= since)
    .map((p) => p.apy as number);
  if (vals.length === 0) return null;
  return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100);
}

export type EarnBalanceCheck = { ok: true } | { ok: false; reason: string };

/**
 * The user's own USDC must move by the amount on the sheet: down by exactly
 * that on deposit; up by that on withdraw (1 base unit of share rounding allowed).
 */
export function checkEarnBalanceChange(kind: "deposit" | "withdraw", before: bigint, after: bigint, amount: bigint): EarnBalanceCheck {
  if (kind === "deposit") {
    return before - after === amount ? { ok: true } : { ok: false, reason: "The test run moved a different amount than shown" };
  }
  const got = after - before;
  const diff = got > amount ? got - amount : amount - got;
  return diff <= 1n ? { ok: true } : { ok: false, reason: "The test run returned a different amount than shown" };
}
