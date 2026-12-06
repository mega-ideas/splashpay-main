// Grow home's "Earn on stablecoins" line: how many vaults the Explore list has
// and the spread of their rates. Pure (unit tested). The count is always the
// real list's length, and the range uses only numbers a source reported.

import { VAULTS, rateText } from "@/lib/yields";

export interface RateRange {
  lowBps: number;
  highBps: number;
}

type RateRow = { slug: string; apyBps: number | null; apy30dBps: number | null };

const usable = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

/**
 * Lowest and highest rate across the Explore vaults: each vault's 30-day
 * average, else today's rate. `override` replaces one vault's numbers (Jupiter
 * Lend USDC uses /api/earn, like everywhere else). Null when nothing reported.
 */
export function vaultRateRange(rows: readonly RateRow[], override?: { slug: string; avgBps?: number | null; todayBps?: number | null }): RateRange | null {
  const rates: number[] = [];
  for (const v of VAULTS) {
    const row = rows.find((r) => r.slug === v.slug);
    const avg = override?.slug === v.slug && (usable(override.avgBps) || usable(override.todayBps)) ? override.avgBps : row?.apy30dBps;
    const today = override?.slug === v.slug && (usable(override.avgBps) || usable(override.todayBps)) ? override.todayBps : row?.apyBps;
    const r = usable(avg) ? avg : usable(today) ? today : null;
    if (r !== null) rates.push(Math.round(r));
  }
  if (rates.length === 0) return null;
  return { lowBps: Math.min(...rates), highBps: Math.max(...rates) };
}

/** "3.46% to 6.60% a year", "4.47% a year", or "rates unavailable right now". */
export function rangeText(r: RateRange | null): string {
  if (!r) return "rates unavailable right now";
  return r.lowBps === r.highBps ? `${rateText(r.lowBps)} a year` : `${rateText(r.lowBps)} to ${rateText(r.highBps)} a year`;
}

/** "6 Solana vaults": the Explore list's real length. */
export function vaultCountText(n: number = VAULTS.length): string {
  return `${n} Solana vault${n === 1 ? "" : "s"}`;
}
