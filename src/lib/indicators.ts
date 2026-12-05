// Chart indicators for the full-screen coin chart, worked out in the browser
// from CoinGecko candles. Pure functions. Display only: these are plain
// numbers for drawing lines, and none of them ever feed a payment.
//
// Every function returns an array the same length as its input, with null
// where there isn't enough data yet (the warm-up), so index i always lines
// up with candle i.

export type Series = Array<number | null>;

const ok = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** Simple moving average: the mean of the last `period` values. First value at index period − 1. */
export function sma(values: readonly number[], period: number): Series {
  const out: Series = new Array(values.length).fill(null);
  if (!(period >= 1) || values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i]!;
    if (i >= period) sum -= values[i - period]!;
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

/**
 * Exponential moving average with k = 2 / (period + 1), seeded with the SMA
 * of the first `period` values (the usual convention). First value at index
 * period − 1. Leading nulls in the input are skipped, so it can run on
 * another indicator's output (MACD's signal line).
 */
export function ema(values: readonly (number | null)[], period: number): Series {
  const out: Series = new Array(values.length).fill(null);
  if (!(period >= 1)) return out;
  const start = values.findIndex(ok);
  if (start < 0 || values.length - start < period) return out;
  const k = 2 / (period + 1);
  let seed = 0;
  for (let i = start; i < start + period; i++) seed += values[i] as number;
  let prev = seed / period;
  out[start + period - 1] = prev;
  for (let i = start + period; i < values.length; i++) {
    const v = values[i];
    if (!ok(v)) continue;
    prev = prev + k * (v - prev);
    out[i] = prev;
  }
  return out;
}

export interface Bands {
  upper: Series;
  middle: Series;
  lower: Series;
}

/**
 * Bollinger Bands: the SMA, plus and minus `mult` standard deviations of the
 * same window. Population standard deviation (divide by N), as charting
 * platforms use. First value at index period − 1.
 */
export function bollinger(values: readonly number[], period = 20, mult = 2): Bands {
  const middle = sma(values, period);
  const upper: Series = new Array(values.length).fill(null);
  const lower: Series = new Array(values.length).fill(null);
  for (let i = period - 1; i < values.length; i++) {
    const m = middle[i];
    if (!ok(m)) continue;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) sq += (values[j]! - m) ** 2;
    const sd = Math.sqrt(sq / period);
    upper[i] = m + mult * sd;
    lower[i] = m - mult * sd;
  }
  return { upper, middle, lower };
}

/**
 * Relative Strength Index with Wilder's smoothing. The first average gain
 * and loss are plain means of the first `period` changes; after that each is
 * (previous × (period − 1) + current) / period. Needs period + 1 values, so
 * the first RSI is at index `period`. No losses gives 100; a flat window
 * (no gains, no losses) gives 50.
 */
export function rsi(values: readonly number[], period = 14): Series {
  const out: Series = new Array(values.length).fill(null);
  if (!(period >= 1) || values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i]! - values[i - 1]!;
    if (d > 0) gain += d;
    else loss -= d;
  }
  gain /= period;
  loss /= period;
  const value = () => (loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss));
  out[period] = value();
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i]! - values[i - 1]!;
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = value();
  }
  return out;
}

export interface Macd {
  macd: Series;
  signal: Series;
  histogram: Series;
}

/**
 * MACD: EMA(fast) − EMA(slow), a signal line that is the EMA(signal) of the
 * MACD line, and the histogram MACD − signal. With 12, 26, 9 the MACD line
 * starts at index 25 and the signal and histogram at index 33.
 */
export function macd(values: readonly number[], fast = 12, slow = 26, signalPeriod = 9): Macd {
  const f = ema(values, fast);
  const s = ema(values, slow);
  const line: Series = values.map((_, i) => (ok(f[i]) && ok(s[i]) ? (f[i] as number) - (s[i] as number) : null));
  const signal = ema(line, signalPeriod);
  const histogram: Series = line.map((m, i) => (ok(m) && ok(signal[i]) ? m - (signal[i] as number) : null));
  return { macd: line, signal, histogram };
}

/* ------------------------------------------------------------- drawings */

export interface ChartPoint {
  /** Chart time, seconds. */
  time: number;
  value: number;
}

/**
 * A trend line for the candles on screen. The line through `a` and `b` is
 * clipped to the span of `times` (sorted chart times, seconds) and each end
 * snapped to the nearest candle time, with its value read off the line there.
 * So a line drawn on one range still shows, in the right place, on another,
 * and never stretches the time axis with times the candles don't have.
 * Null when the line misses the span or is shorter than one candle.
 */
export function trendSegment(a: ChartPoint, b: ChartPoint, times: readonly number[]): [ChartPoint, ChartPoint] | null {
  if (times.length < 2 || !ok(a.time) || !ok(b.time) || !ok(a.value) || !ok(b.value) || a.time === b.time) return null;
  const [p, q] = a.time < b.time ? [a, b] : [b, a];
  const first = times[0]!;
  const last = times[times.length - 1]!;
  const from = Math.max(p.time, first);
  const to = Math.min(q.time, last);
  if (!(to > from)) return null;
  const slope = (q.value - p.value) / (q.time - p.time);
  const at = (t: number) => p.value + slope * (t - p.time);
  const t0 = nearest(times, from);
  const t1 = nearest(times, to);
  if (t1 <= t0) return null;
  return [
    { time: t0, value: at(t0) },
    { time: t1, value: at(t1) },
  ];
}

/** The value in sorted `times` closest to `t`. */
export function nearest(times: readonly number[], t: number): number {
  let lo = 0;
  let hi = times.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid]! < t) lo = mid + 1;
    else hi = mid;
  }
  const after = times[lo]!;
  const before = lo > 0 ? times[lo - 1]! : after;
  return Math.abs(t - before) <= Math.abs(after - t) ? before : after;
}
