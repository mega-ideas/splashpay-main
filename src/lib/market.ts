import { z } from "zod";

// Market (spec P1, section 6). Pure helpers shared by the server and the
// screens: segments, input schemas, display formatting and chart maths.
//
// Market prices are display-only numbers from CoinGecko. They are never used
// to build a transaction or to work out an amount of money.

/* ---------------------------------------------------------------- segments */

export const SEGMENTS = ["top", "solana", "stocks", "stable"] as const;
export type Segment = (typeof SEGMENTS)[number];

export interface SegmentInfo {
  label: string;
  /** CoinGecko category id for `/coins/markets?category=`, or null for all coins. */
  category: string | null;
}

/**
 * Category ids checked against CoinGecko's `/coins/categories/list` on
 * 5 Dec 2026: `solana-ecosystem` ("Solana Ecosystem"), `xstocks-ecosystem`
 * ("BackedFi xStocks Ecosystem", tokenized US stocks on Solana) and
 * `stablecoins` ("Stablecoins").
 */
export const SEGMENT_INFO: Record<Segment, SegmentInfo> = {
  top: { label: "Top coins", category: null },
  solana: { label: "Solana", category: "solana-ecosystem" },
  stocks: { label: "Stocks", category: "xstocks-ecosystem" },
  stable: { label: "Stablecoins", category: "stablecoins" },
};

export const VS = ["myr", "usd"] as const;
export type Vs = (typeof VS)[number];

export const RANGES = ["24H", "7D", "1M", "1Y"] as const;
export type Range = (typeof RANGES)[number];

/** Days for `/coins/{id}/market_chart`, and the words for each range. */
export const RANGE_INFO: Record<Range, { days: number; words: string }> = {
  "24H": { days: 1, words: "past 24 hours" },
  "7D": { days: 7, words: "past 7 days" },
  "1M": { days: 30, words: "past month" },
  "1Y": { days: 365, words: "past year" },
};

/* ----------------------------------------------------------------- schemas */

export const segmentSchema = z.enum(SEGMENTS);
export const vsSchema = z.enum(VS);
export const rangeSchema = z.enum(RANGES);
/**
 * CoinGecko coin ids: lowercase letters, digits, "-" and "_" (every id in
 * /coins/list matched this on 5 Dec 2026). No "/", "?", "&" or ".", so an id
 * can't change the CoinGecko path it's put into.
 */
export const coinIdSchema = z.string().regex(/^[a-z0-9_-]{1,100}$/);

export const listQuerySchema = z.object({
  segment: segmentSchema.default("top"),
  vs: vsSchema.default("myr"),
});

export const coinQuerySchema = z.object({
  id: coinIdSchema,
  vs: vsSchema.default("myr"),
  range: rangeSchema.default("7D"),
});

/** Read a query value that may be missing or repeated. */
export function param(v: string | string[] | null | undefined): string | undefined {
  if (Array.isArray(v)) return v[0];
  return v ?? undefined;
}

export function parseSegment(v: string | string[] | null | undefined): Segment {
  const r = segmentSchema.safeParse(param(v));
  return r.success ? r.data : "top";
}

export function parseVs(v: string | string[] | null | undefined): Vs {
  const r = vsSchema.safeParse(param(v));
  return r.success ? r.data : "myr";
}

/** CoinGecko `/coins/markets` path for a segment. */
export function marketsPath(segment: Segment, vs: Vs, perPage = 20): string {
  const cat = SEGMENT_INFO[segment].category;
  return (
    `/coins/markets?vs_currency=${vs}&order=market_cap_desc&per_page=${perPage}&page=1` +
    `&sparkline=true&price_change_percentage=24h${cat ? `&category=${cat}` : ""}`
  );
}

/* ------------------------------------------------------------ watch / perps */

/** Tokenized stocks are watch-only: they aren't offered to users in Malaysia. */
export function isWatchOnly(id: string): boolean {
  return id.endsWith("-xstock");
}

/** Jupiter Perps markets (SOL, ETH, BTC). Link-out only; Splash offers no perps. */
export const PERPS_IDS = ["solana", "ethereum", "bitcoin"] as const;
export const PERPS_URL = "https://jup.ag/perps";

export function hasPerps(id: string): boolean {
  return (PERPS_IDS as readonly string[]).includes(id);
}

/* ------------------------------------------------------------------- pegs */

/** US-dollar stablecoins we peg-check in the Stablecoins list (CoinGecko ids). */
export const USD_STABLE_IDS = [
  "tether",
  "usd-coin",
  "usds",
  "ethena-usde",
  "dai",
  "paypal-usd",
  "global-dollar",
  "first-digital-usd",
  "ripple-usd",
  "usd1-wlfi",
] as const;

/** MYRC, the ringgit stablecoin, on CoinGecko. */
export const MYRC_ID = "blox-myrc";

/** Same ±1% band as the checkout peg check (spec 5.1). */
export const PEG_TOLERANCE = 0.01;

export type PegStatus = "on" | "off";

/** Is a price within ±1% of its peg (1 US$ or RM 1)? */
export function pegStatus(price: number, target = 1, tolerance = PEG_TOLERANCE): PegStatus | null {
  if (!Number.isFinite(price) || price <= 0) return null;
  // A hair of slack so 1.01 counts as within 1% despite float rounding.
  return Math.abs(price - target) <= target * tolerance + 1e-9 ? "on" : "off";
}

/* --------------------------------------------------------------- exchanges */

export interface Exchange {
  name: string;
  /** Two-letter text badge: no logos. */
  badge: string;
  note: string;
  url: string;
}

/**
 * Digital asset exchanges registered with the Securities Commission Malaysia,
 * from the SC's "List of Registered Digital Asset Exchanges" and the links on
 * sc.com.my/digital-assets, checked on 5 Dec 2026.
 */
export const EXCHANGES: readonly Exchange[] = [
  { name: "Hata", badge: "HA", note: "HATA Digital · RM bank transfer", url: "https://hata.io/home" },
  { name: "Luno Malaysia", badge: "LU", note: "Registered exchange", url: "https://www.luno.com/en/my" },
  { name: "MX Global", badge: "MX", note: "Registered exchange", url: "https://mxglobal.com.my/" },
  { name: "SINEGY DAX", badge: "SI", note: "Registered exchange", url: "https://sinegy.com/" },
  { name: "Kinetic DAX", badge: "KI", note: "Registered exchange", url: "https://kdx.com.my/" },
];

export const EXCHANGES_CHECKED = "5 Dec 2026";
export const SC_LIST_URL = "https://www.sc.com.my/regulation/guidelines/recognizedmarkets/list-of-registered-digital-asset-exchanges";

/* -------------------------------------------------------------- formatting */

function group(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Fixed decimals with thousands separators, no locale surprises. */
function fixed(n: number, decimals: number): string {
  const s = Math.abs(n).toFixed(decimals);
  const [whole = "0", frac] = s.split(".");
  return `${group(whole)}${frac ? `.${frac}` : ""}`;
}

/** How many decimals a price needs: 2 above 1, 4 above 0.01, else 4 significant digits. */
export function priceDecimals(n: number): number {
  const a = Math.abs(n);
  if (a >= 1 || a === 0) return 2;
  if (a >= 0.01) return 4;
  return Math.min(12, -Math.floor(Math.log10(a)) + 3);
}

export function currencyPrefix(vs: Vs): string {
  return vs === "myr" ? "RM " : "US$";
}

/** "RM 278.13", "US$0.8239", "US$0.000002016". Display only. */
export function formatPrice(n: number | null | undefined, vs: Vs): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  return `${n < 0 ? "-" : ""}${currencyPrefix(vs)}${fixed(n, priceDecimals(n))}`;
}

/** "RM 39.13B", "US$7.16B", "RM 812.40M". Display only. */
export function formatCompact(n: number | null | undefined, vs: Vs): string {
  if (n === null || n === undefined || !Number.isFinite(n) || n < 0) return "–";
  const units: Array<[number, string]> = [
    [1e12, "T"],
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ];
  for (const [size, suffix] of units) {
    if (n >= size) return `${currencyPrefix(vs)}${fixed(n / size, 2)}${suffix}`;
  }
  return `${currencyPrefix(vs)}${fixed(n, 2)}`;
}

/** "+2.6%", "−1.1%" (a real minus sign), "0.0%"; null shows a dash. */
export function formatPct(pct: number | null | undefined, decimals = 1): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return "–";
  const r = Number(pct.toFixed(decimals));
  if (r === 0) return `${(0).toFixed(decimals)}%`;
  return `${r > 0 ? "+" : "−"}${Math.abs(r).toFixed(decimals)}%`;
}

export type Trend = "up" | "down" | "flat";

export function trendOf(pct: number | null | undefined): Trend {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return "flat";
  const r = Number(pct.toFixed(1));
  return r > 0 ? "up" : r < 0 ? "down" : "flat";
}

/** Percentage change from the first to the last value. */
export function changePct(values: readonly number[]): number | null {
  if (values.length < 2) return null;
  const first = values[0]!;
  const last = values[values.length - 1]!;
  if (!Number.isFinite(first) || !Number.isFinite(last) || first <= 0) return null;
  return ((last - first) / first) * 100;
}

/** "14:05" in the reader's own time zone. */
export function clockTime(iso: string, locale?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "–";
  return d.toLocaleTimeString(locale ?? "en-MY", { hour: "2-digit", minute: "2-digit", hour12: false });
}

/* ------------------------------------------------------------------ charts */

/** Keep at most `max` points, always including the first and the last. */
export function downsample<T>(points: readonly T[], max: number): T[] {
  if (max < 2 || points.length <= max) return points.slice();
  const out: T[] = [];
  const step = (points.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(points[Math.round(i * step)]!);
  return out;
}

export interface ChartGeometry {
  /** SVG path for the price line. */
  line: string;
  /** Closed SVG path under the line, for a flat tint. */
  area: string;
  min: number;
  max: number;
  /** Where the high and low sit, as 0–1 of the width. */
  maxX: number;
  minX: number;
  /** Where the last point sits, in SVG units. */
  last: { x: number; y: number };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Build an SVG path for prices drawn left to right in a `width` x `height`
 * box, with `pad` units kept clear top and bottom. Returns null when there's
 * nothing to draw. A flat series draws a line through the middle.
 */
export function chartGeometry(values: readonly number[], width: number, height: number, pad = 0): ChartGeometry | null {
  const v = values.filter((n) => Number.isFinite(n));
  if (v.length < 2 || width <= 0 || height <= 2 * pad) return null;
  let min = Infinity;
  let max = -Infinity;
  let minI = 0;
  let maxI = 0;
  v.forEach((n, i) => {
    if (n < min) {
      min = n;
      minI = i;
    }
    if (n > max) {
      max = n;
      maxI = i;
    }
  });
  const span = max - min;
  const inner = height - 2 * pad;
  const x = (i: number) => r2((i / (v.length - 1)) * width);
  const y = (n: number) => r2(span === 0 ? height / 2 : pad + (1 - (n - min) / span) * inner);
  const pts = v.map((n, i) => `${x(i)},${y(n)}`);
  const line = `M${pts.join(" L")}`;
  const area = `${line} L${r2(width)},${r2(height)} L0,${r2(height)} Z`;
  return {
    line,
    area,
    min,
    max,
    maxX: maxI / (v.length - 1),
    minX: minI / (v.length - 1),
    last: { x: x(v.length - 1), y: y(v[v.length - 1]!) },
  };
}

/* -------------------------------------------------------------- API shapes */

export interface MarketRow {
  id: string;
  symbol: string;
  name: string;
  /** CoinGecko image URL (their own hosts only), loaded at runtime. */
  image: string | null;
  price: number;
  change24h: number | null;
  rank: number | null;
  /** 7-day shape for the sparkline (CoinGecko gives it in US$; shape only). */
  spark: number[];
  /** Stablecoins only: peg check against 1 US$ or RM 1. */
  peg: { status: PegStatus; against: "USD" | "MYR"; price: number } | null;
}

export interface MarketListResponse {
  segment: Segment;
  vs: Vs;
  rows: MarketRow[];
  asOf: string;
  stale: boolean;
  source: "CoinGecko";
}

export interface CoinDetailResponse {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  rank: number | null;
  vs: Vs;
  range: Range;
  price: number;
  change24h: number | null;
  marketCap: number | null;
  volume24h: number | null;
  fdv: number | null;
  watchOnly: boolean;
  perps: boolean;
  /** Prices over the range as [ms, price], or null if the chart call failed. */
  chart: { points: Array<[number, number]>; change: number | null } | null;
  asOf: string;
  stale: boolean;
  source: "CoinGecko";
}
