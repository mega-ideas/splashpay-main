import { RANGE_INFO, type Candle, type Range, type Vs } from "@/lib/market";

// Candles for the coin chart (Market detail). Pure functions: which CoinGecko
// calls a range needs on each plan, and turning the answers into candles with
// volume. Display only: none of these numbers ever feed a transaction.
//
// Checked live on 5 Dec 2026 with a Pro key:
//   /coins/{id}/ohlc?days=1 → 48 × 30 min; days=30&interval=hourly → 720 × 1 h;
//   days=max → ~1243 × 4 days; days=365&interval=daily is refused.
//   /coins/{id}/ohlc/range?from&to (unix s)&interval=daily → daily, at most
//   180 days per call (CoinGecko docs); 90 days gave 91 candles.
//   OHLC timestamps are the candle's close time (CoinGecko docs).
// On the demo plan (keyless or a Demo key) `interval` and /ohlc/range are
// paid-only, and plain /ohlc picks the size: 1 day → 30 min, 7–30 days → 4 h,
// more → 4 days.

export type CgPlan = "demo" | "pro";

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

/** The candle sizes CoinGecko gives. */
export const INTERVALS_MS = [30 * MINUTE_MS, HOUR_MS, 4 * HOUR_MS, DAY_MS, 4 * DAY_MS] as const;

/** `/ohlc/range` with interval=daily: at most 180 days per call. */
export const RANGE_CHUNK_DAYS = 180;

/** How long candles count as fresh, per range: short for 1D, longer for long ranges. */
export const CANDLE_TTL_MS: Record<Range, number> = {
  "1D": 45_000,
  "7D": 2 * MINUTE_MS,
  "1M": 5 * MINUTE_MS,
  "3M": 15 * MINUTE_MS,
  "1Y": 30 * MINUTE_MS,
  MAX: 60 * MINUTE_MS,
};

export interface CandleQuery {
  /** CoinGecko paths for the OHLC candles: one, or several /ohlc/range chunks, oldest first. */
  ohlc: string[];
  /** CoinGecko path for the 24h volumes over the same span. */
  volume: string;
  /** Expected candle size. The data has the last word (see inferIntervalMs). */
  intervalMs: number;
  ttlMs: number;
}

/** Split [from, to] (unix seconds) into spans of at most `maxSpan` seconds, oldest first. */
export function rangeChunks(from: number, to: number, maxSpan: number): Array<[number, number]> {
  if (!(to > from) || !(maxSpan > 0)) return [];
  const out: Array<[number, number]> = [];
  for (let end = to; end > from; end -= maxSpan) out.unshift([Math.max(from, end - maxSpan), end]);
  return out;
}

/**
 * The CoinGecko calls for one coin, unit and range.
 *
 * | Range | Pro                                        | Demo              |
 * |-------|--------------------------------------------|-------------------|
 * | 1D    | /ohlc days=1 → 30 min                      | same → 30 min     |
 * | 7D    | /ohlc days=7&interval=hourly → 1 h         | days=7 → 4 h      |
 * | 1M    | /ohlc days=30&interval=hourly → 1 h        | days=30 → 4 h     |
 * | 3M    | /ohlc/range 90 days, daily → 1 day         | days=90 → 4 days  |
 * | 1Y    | /ohlc/range 365 days in 180-day chunks     | days=365 → 4 days |
 * | Max   | /ohlc days=max → 4 days                    | same → 4 days     |
 *
 * Max stays on 4-day candles: daily for a coin's whole life would take one
 * /ohlc/range call per 180 days (about 30 for Bitcoin) per load.
 *
 * `/ohlc/range`'s `to` is rounded down to the hour, so the path (the cache
 * key) holds still between calls instead of changing every second.
 */
export function candleQuery(id: string, vs: Vs, range: Range, plan: CgPlan, nowMs: number): CandleQuery {
  const coin = `/coins/${encodeURIComponent(id)}`;
  const days = RANGE_INFO[range].days;
  const ttlMs = CANDLE_TTL_MS[range];
  const ohlc = (q: string) => `${coin}/ohlc?vs_currency=${vs}&${q}`;
  const volume = (q: string) => `${coin}/market_chart?vs_currency=${vs}&${q}`;

  if (plan === "pro") {
    switch (range) {
      case "1D":
        return { ohlc: [ohlc("days=1")], volume: volume("days=1"), intervalMs: 30 * MINUTE_MS, ttlMs };
      case "7D":
      case "1M":
        return { ohlc: [ohlc(`days=${days}&interval=hourly`)], volume: volume(`days=${days}&interval=hourly`), intervalMs: HOUR_MS, ttlMs };
      case "3M":
      case "1Y": {
        const to = Math.floor(nowMs / HOUR_MS) * (HOUR_MS / 1000);
        const from = to - (days as number) * (DAY_MS / 1000);
        const chunks = rangeChunks(from, to, RANGE_CHUNK_DAYS * (DAY_MS / 1000));
        return {
          ohlc: chunks.map(([f, t]) => `${coin}/ohlc/range?vs_currency=${vs}&from=${f}&to=${t}&interval=daily`),
          volume: volume(`days=${days}&interval=daily`),
          intervalMs: DAY_MS,
          ttlMs,
        };
      }
      case "MAX":
        return { ohlc: [ohlc("days=max")], volume: volume("days=max&interval=daily"), intervalMs: 4 * DAY_MS, ttlMs };
    }
  }

  const intervalMs = days === 1 ? 30 * MINUTE_MS : days !== "max" && days <= 30 ? 4 * HOUR_MS : 4 * DAY_MS;
  return { ohlc: [ohlc(`days=${days}`)], volume: volume(`days=${days}`), intervalMs, ttlMs };
}

const fin = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** [close ms, open, high, low, close] */
export type OhlcRow = [number, number, number, number, number];

/**
 * CoinGecko OHLC rows, checked: finite, positive, high ≥ open/close ≥ low.
 * Accepts one answer or several range chunks; sorted by time, and where
 * chunks overlap the later chunk wins.
 */
export function parseOhlc(...answers: unknown[]): OhlcRow[] {
  const byTime = new Map<number, OhlcRow>();
  for (const raw of answers) {
    if (!Array.isArray(raw)) continue;
    for (const r of raw) {
      if (!Array.isArray(r) || r.length < 5) continue;
      const [t, o, h, l, c] = r as unknown[];
      if (!fin(t) || !fin(o) || !fin(h) || !fin(l) || !fin(c)) continue;
      if (t <= 0 || o <= 0 || h <= 0 || l <= 0 || c <= 0) continue;
      if (h < Math.max(o, c, l) || l > Math.min(o, c, h)) continue;
      byTime.set(t, [t, o, h, l, c]);
    }
  }
  return [...byTime.values()].sort((a, b) => a[0] - b[0]);
}

/** `total_volumes` from /market_chart as [ms, 24h volume], checked and sorted. */
export function parseVolumes(raw: unknown): Array<[number, number]> {
  const list = raw && typeof raw === "object" ? (raw as { total_volumes?: unknown }).total_volumes : null;
  if (!Array.isArray(list)) return [];
  return list
    .filter((p): p is [number, number] => Array.isArray(p) && fin(p[0]) && fin(p[1]) && p[0] > 0 && p[1] >= 0)
    .map((p) => [p[0], p[1]] as [number, number])
    .sort((a, b) => a[0] - b[0]);
}

/**
 * The candle size the data actually has: the median gap between candles,
 * snapped to the nearest size CoinGecko gives. `fallback` when there are
 * too few candles to tell.
 */
export function inferIntervalMs(times: readonly number[], fallback: number): number {
  const gaps: number[] = [];
  for (let i = 1; i < times.length; i++) {
    const g = times[i]! - times[i - 1]!;
    if (g > 0) gaps.push(g);
  }
  if (gaps.length === 0) return fallback;
  gaps.sort((a, b) => a - b);
  const median = gaps[Math.floor(gaps.length / 2)]!;
  let best: number = INTERVALS_MS[0];
  for (const size of INTERVALS_MS) if (Math.abs(Math.log(median / size)) < Math.abs(Math.log(median / best))) best = size;
  return best;
}

/**
 * Candles with volume. CoinGecko stamps a candle at its close, so each one
 * opens `intervalMs` earlier. CoinGecko's volume is a rolling 24-hour figure
 * sampled over time, not a per-candle sum, so each candle gets the last
 * sample taken inside it (open, close]: "24h volume as of this candle".
 * Summing samples would count the same trades many times.
 */
export function buildCandles(ohlc: readonly OhlcRow[], volumes: ReadonlyArray<[number, number]>, intervalMs: number): Candle[] {
  const out: Candle[] = [];
  let j = 0;
  for (const [close, o, h, l, c] of ohlc) {
    const open = close - intervalMs;
    // Skip samples before this candle; then take the last one at or before its close.
    while (j < volumes.length && volumes[j]![0] <= open) j++;
    let v: number | null = null;
    while (j < volumes.length && volumes[j]![0] <= close) {
      v = volumes[j]![1];
      j++;
    }
    out.push({ t: open, o, h, l, c, v });
  }
  return out;
}

/**
 * Lightweight Charts refuses values beyond ±(2^53 − 1) / 100 (about 9e13).
 * Bitcoin's 24h volume in rupiah is around 3e14, so the volume bars are drawn
 * divided by a power of ten that keeps the largest under 1e12. Bars only show
 * relative height (their scale is hidden); the readout shows the real figure.
 */
export const CHART_VALUE_SAFE = 1e12;

export function volumeDivisor(values: ReadonlyArray<number | null>): number {
  let max = 0;
  for (const v of values) if (v !== null && Number.isFinite(v) && v > max) max = v;
  if (max <= CHART_VALUE_SAFE) return 1;
  return 10 ** Math.ceil(Math.log10(max / CHART_VALUE_SAFE));
}

/** % from the first candle's open to the last candle's close. */
export function candlesChange(candles: readonly Candle[]): number | null {
  if (candles.length === 0) return null;
  const first = candles[0]!.o;
  const last = candles[candles.length - 1]!.c;
  if (!(first > 0) || !fin(last)) return null;
  return ((last - first) / first) * 100;
}

/** One candle's change: from the previous close if there is one, else from its own open. */
export function candleChange(c: Candle, prev?: Candle | null): number | null {
  const base = prev ? prev.c : c.o;
  if (!(base > 0) || !fin(c.c)) return null;
  return ((c.c - base) / base) * 100;
}

/* ------------------------------------------------------------- time zones */

/** A zone's offset from UTC in seconds at a moment (MYT is +28800, WIB +25200). */
export function tzOffsetSec(tz: string, ms: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(new Date(ms));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 1000);
}

/**
 * A chart time (seconds) that the chart, which draws in UTC, shows as the
 * zone's wall-clock time. Malaysia and Western Indonesia have no daylight
 * saving, so one offset holds for every candle.
 */
export function toChartTime(ms: number, offsetSec: number): number {
  return Math.floor(ms / 1000) + offsetSec;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Wall-clock parts of a moment in a zone, worked out from its offset. */
function wall(ms: number, offsetSec: number) {
  const d = new Date(ms + offsetSec * 1000);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth(), d: d.getUTCDate(), wd: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes() };
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * When a candle opened, in the zone: "Fri 5 Dec, 14:30" for intraday
 * candles, "5 Dec 2026" for daily and longer.
 */
export function formatCandleTime(ms: number, intervalMs: number, offsetSec: number): string {
  if (!fin(ms)) return "–";
  const w = wall(ms, offsetSec);
  if (intervalMs >= DAY_MS) return `${w.d} ${MONTHS[w.mo]} ${w.y}`;
  return `${DAYS[w.wd]} ${w.d} ${MONTHS[w.mo]}, ${pad2(w.h)}:${pad2(w.mi)}`;
}

/** Time-axis tick labels for a chart time already shifted to wall-clock (see toChartTime). */
export function formatTick(chartTimeSec: number, kind: "year" | "month" | "day" | "time"): string {
  const w = wall(chartTimeSec * 1000, 0);
  switch (kind) {
    case "year":
      return String(w.y);
    case "month":
      return MONTHS[w.mo]!;
    case "day":
      return `${w.d} ${MONTHS[w.mo]}`;
    case "time":
      return `${pad2(w.h)}:${pad2(w.mi)}`;
  }
}
