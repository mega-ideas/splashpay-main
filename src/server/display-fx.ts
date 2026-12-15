import "server-only";
import { cgFetch } from "@/server/coingecko";
import { CG_VS, DISPLAY_CURRENCIES, type DisplayCurrency } from "@/lib/currency";
import { toFixed } from "@/server/fiat";

/**
 * One rate table for the whole app's display currency (Part 1, 16 Dec 2026).
 *
 * USDC is the pivot, so this is a single CoinGecko call asking what one USDC
 * is worth in each of the twelve currencies. Ringgit is one of the twelve,
 * which is what makes the conversion work: the ledger is sen, and
 * `senToDisplayMinor` goes sen -> USDC -> target using `myr` and the target
 * from this same response. Taking both legs from one call means they can
 * never be minutes apart.
 */

export interface DisplayFx {
  /** Units per 1 USDC, 1e8 fixed point, as strings. Missing codes are absent. */
  perUsdc: Partial<Record<DisplayCurrency, string>>;
  asOf: string;
  stale: boolean;
  source: "CoinGecko";
}

export const DISPLAY_FX_PATH = `/simple/price?ids=usd-coin&vs_currencies=${DISPLAY_CURRENCIES.map(
  (c) => CG_VS[c],
).join(",")}&precision=full`;

export async function getDisplayFx(): Promise<DisplayFx> {
  const r = await cgFetch<Record<string, Record<string, number>>>(DISPLAY_FX_PATH, { ttlMs: 60_000 });
  const row = r.value["usd-coin"] ?? {};
  const perUsdc: Partial<Record<DisplayCurrency, string>> = {};
  for (const c of DISPLAY_CURRENCIES) {
    const fixed = toFixed(row[CG_VS[c]]);
    // A currency CoinGecko didn't price is left out rather than guessed, so
    // the screen can say the rate is missing instead of showing a wrong one.
    if (fixed) perUsdc[c] = fixed.toString();
  }
  return { perUsdc, asOf: r.asOf.toISOString(), stale: r.stale, source: "CoinGecko" };
}
