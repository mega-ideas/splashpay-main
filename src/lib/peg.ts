import { RATE_DECIMALS, RATE_SCALE, deviationBps, formatUnits } from "@/lib/money";

// Peg check for the stablecoins Splash holds (spec 6): did the coin stay
// within ±1% of its own currency over the last 7 days? Prices arrive from
// CoinGecko as numbers and are turned into fixed point (1e8) once, on the
// server, so everything here is integer math in basis points.

/** ±1% band, in basis points. */
export const PEG_BAND_BPS = 100;
export const PEG_DAYS = 7;
/** Fewer samples than this over 7 days isn't enough to call the peg held. */
export const MIN_PEG_SAMPLES = 24;
/** Points kept for the small chart on the coin detail screen. */
export const PEG_SERIES_POINTS = 42;

export type PegCurrency = "USD" | "MYR";
export type PegStatus = "held" | "off-peg" | "unavailable";

export interface PegCheck {
  symbol: string;
  peg: PegCurrency;
  status: PegStatus;
  /** Latest price in its own currency, fixed point 1e8, as a string. Null if CoinGecko had none. */
  price: string | null;
  /** |price − 1| in bps, null when there's no price. */
  currentBps: number | null;
  /** Largest |deviation| over the window, in bps. */
  maxBps: number | null;
  samples: number;
  days: number;
  bandBps: number;
  /** Signed deviation in bps, oldest first, downsampled for the chart. */
  series: number[];
  asOf: string | null;
  stale: boolean;
  /** Plain-English reason when status is "unavailable". */
  reason: string | null;
  source: "CoinGecko";
}

/** (a − b) / b in bps, signed and rounded toward zero. */
export function signedDeviationBps(a: bigint, b: bigint): number {
  const d = deviationBps(a, b);
  return a < b ? -d : d;
}

/** Keep `n` evenly spaced items (always the first and last). */
export function downsample<T>(items: readonly T[], n: number): T[] {
  if (items.length <= n || n < 2) return items.slice();
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(items[Math.round((i * (items.length - 1)) / (n - 1))]!);
  return out;
}

/**
 * Judge a peg from fixed-point prices (1e8 = exactly 1 unit of its currency).
 * Held means every sample and the current price sit inside the band.
 */
export function evaluatePeg(input: {
  history: readonly bigint[];
  current: bigint | null;
  bandBps?: number;
  minSamples?: number;
}): { status: PegStatus; currentBps: number | null; maxBps: number | null; samples: number; series: number[] } {
  const band = input.bandBps ?? PEG_BAND_BPS;
  const min = input.minSamples ?? MIN_PEG_SAMPLES;
  const prices = input.history.filter((p) => p > 0n);
  const signed = prices.map((p) => signedDeviationBps(p, RATE_SCALE));
  const currentBps = input.current !== null && input.current > 0n ? deviationBps(input.current, RATE_SCALE) : null;
  const all = [...signed.map(Math.abs), ...(currentBps !== null ? [currentBps] : [])];
  const maxBps = all.length ? Math.max(...all) : null;
  const series = downsample(signed, PEG_SERIES_POINTS);
  if (prices.length < min) return { status: "unavailable", currentBps, maxBps, samples: prices.length, series };
  return { status: maxBps !== null && maxBps <= band ? "held" : "off-peg", currentBps, maxBps, samples: prices.length, series };
}

/** 123 bps -> "1.23%". */
export function formatBps(bps: number): string {
  if (!Number.isInteger(bps)) throw new Error(`bps must be an integer: ${bps}`);
  return `${bps < 0 ? "-" : ""}${formatUnits(BigInt(Math.abs(bps)), 2)}%`;
}

/** Fixed-point price to "1.000" (3 places). */
export function formatPegPrice(price: bigint): string {
  return formatUnits(price, RATE_DECIMALS, 3);
}

/** "1 MYRC = RM 1.000", "1 USDC = US$ 1.000". */
export function pegLine(symbol: string, peg: PegCurrency, price: bigint): string {
  return `1 ${symbol} = ${peg === "MYR" ? "RM" : "US$"} ${formatPegPrice(price)}`;
}

/** One-line verdict for the coin detail screen. */
export function pegVerdict(c: Pick<PegCheck, "status" | "maxBps" | "days" | "bandBps" | "reason">): string {
  if (c.status === "held") return `Held within ±${formatBps(c.bandBps)} of its peg · last ${c.days} days`;
  if (c.status === "off-peg") return `Moved ${formatBps(c.maxBps ?? 0)} from its peg in the last ${c.days} days`;
  return c.reason ?? "Couldn't check the peg right now.";
}
