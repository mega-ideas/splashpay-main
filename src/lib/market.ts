import { z } from "zod";
import { COIN_LIST_IDS, type ShariahRuling } from "@/lib/coin-listings";
import { tokensFor } from "@/lib/solana/tokens";

// Market (spec P1, section 6). Pure helpers shared by the server and the
// screens: segments, input schemas, display formatting and chart maths.
//
// Market prices are display-only numbers from CoinGecko. They are never used
// to build a transaction or to work out an amount of money.

/* ---------------------------------------------------------------- segments */

export const SEGMENTS = ["top", "stocks", "stable"] as const;
export type Segment = (typeof SEGMENTS)[number];

export interface SegmentInfo {
  label: string;
  /** CoinGecko category id for `/coins/markets?category=`, or null for the Coins list. */
  category: string | null;
}

/**
 * "top" is the Coins list: every coin on Hata or Luno Malaysia (see
 * coin-listings). Its key stays "top" so old `?segment=top` links still work.
 * The Solana list was dropped on 8 Dec 2026 (Coins, Stocks, Stablecoins is
 * enough); an old `?segment=solana` link opens Coins. Category ids checked
 * against CoinGecko's `/coins/categories/list` on 5 Dec 2026: `xstocks-ecosystem`
 * ("BackedFi xStocks Ecosystem", tokenized US stocks on Solana) and
 * `stablecoins` ("Stablecoins").
 */
export const SEGMENT_INFO: Record<Segment, SegmentInfo> = {
  top: { label: "Coins", category: null },
  stocks: { label: "Stocks", category: "xstocks-ecosystem" },
  stable: { label: "Stablecoins", category: "stablecoins" },
};

/** The Coins list's filter: everything on Hata and Luno (the default), or only coins with an SC Shariah ruling. */
export const COIN_FILTERS = ["shariah", "all"] as const;
export type CoinFilter = (typeof COIN_FILTERS)[number];

export const COIN_FILTER_LABEL: Record<CoinFilter, string> = { shariah: "Shariah-compliant", all: "All" };

/**
 * What Market prices coins in. The same twelve the app's display currency
 * offers, so a list never contradicts the balance above it: pick rupiah once
 * and the wallet, the coin list and the coin page all read in rupiah
 * (16 Dec 2026). CoinGecko prices against every one of these directly.
 */
export const VS = ["myr", "usd", "idr", "sgd", "php", "thb", "vnd", "eur", "gbp", "aud", "cad", "ngn"] as const;
export type Vs = (typeof VS)[number];

/** Currency picker labels: ISO codes, so the picker reads the same everywhere. */
export const VS_LABEL: Record<Vs, string> = {
  myr: "MYR",
  usd: "USD",
  idr: "IDR",
  sgd: "SGD",
  php: "PHP",
  thb: "THB",
  vnd: "VND",
  eur: "EUR",
  gbp: "GBP",
  aud: "AUD",
  cad: "CAD",
  ngn: "NGN",
};

/** The currency's name, under its code in the picker. */
export const VS_NAME: Record<Vs, string> = {
  myr: "Malaysian ringgit",
  usd: "US dollar",
  idr: "Indonesian rupiah",
  sgd: "Singapore dollar",
  php: "Philippine peso",
  thb: "Thai baht",
  vnd: "Vietnamese dong",
  eur: "Euro",
  gbp: "British pound",
  aud: "Australian dollar",
  cad: "Canadian dollar",
  ngn: "Nigerian naira",
};

/** The display currency as Market's `vs` code: "MYR" -> "myr". */
export function vsForCurrency(code: string): Vs {
  const lower = code.toLowerCase();
  return (VS as readonly string[]).includes(lower) ? (lower as Vs) : "usd";
}

/** The `?vs=` to carry a non-default unit into a link ("" for RM, the default). */
export function vsQuery(vs: Vs): string {
  return vs === "myr" ? "" : `?vs=${vs}`;
}

export interface Zone {
  tz: "Asia/Kuala_Lumpur" | "Asia/Jakarta" | "Asia/Singapore" | "Asia/Manila" | "Asia/Bangkok";
  abbr: "MYT" | "WIB" | "SGT" | "PHT" | "ICT";
  /** Offset from UTC in seconds. Neither zone has daylight saving (checked in tests against Intl). */
  offsetSec: number;
}

/** Times on charts: the picked currency's home time (Malaysian time for ringgit and US$). */
export function zoneFor(vs: Vs): Zone {
  if (vs === "idr") return { tz: "Asia/Jakarta", abbr: "WIB", offsetSec: 7 * 3600 };
  if (vs === "thb") return { tz: "Asia/Bangkok", abbr: "ICT", offsetSec: 7 * 3600 };
  if (vs === "sgd") return { tz: "Asia/Singapore", abbr: "SGT", offsetSec: 8 * 3600 };
  if (vs === "php") return { tz: "Asia/Manila", abbr: "PHT", offsetSec: 8 * 3600 };
  return { tz: "Asia/Kuala_Lumpur", abbr: "MYT", offsetSec: 8 * 3600 };
}

export const RANGES = ["1D", "7D", "1M", "3M", "1Y", "MAX"] as const;
export type Range = (typeof RANGES)[number];

/** Button label, days of history, and the words for each range. */
export const RANGE_INFO: Record<Range, { label: string; days: number | "max"; words: string }> = {
  "1D": { label: "1D", days: 1, words: "past 24 hours" },
  "7D": { label: "7D", days: 7, words: "past 7 days" },
  "1M": { label: "1M", days: 30, words: "past month" },
  "3M": { label: "3M", days: 90, words: "past 3 months" },
  "1Y": { label: "1Y", days: 365, words: "past year" },
  MAX: { label: "Max", days: "max", words: "all time" },
};

/** A coin page link that keeps a non-default unit and range: "/market/solana?vs=idr&range=1M". */
export function coinHref(id: string, vs: Vs, range: Range = "7D"): string {
  const q = new URLSearchParams();
  if (vs !== "myr") q.set("vs", vs);
  if (range !== "7D") q.set("range", range);
  const s = q.toString();
  return `/market/${encodeURIComponent(id)}${s ? `?${s}` : ""}`;
}

/** The Market list's address for a list, filter and unit: "/market?segment=stocks&vs=usd". */
export function marketListHref(segment: Segment, vs: Vs, filter: CoinFilter): string {
  const q = new URLSearchParams();
  if (segment !== "top") q.set("segment", segment);
  else if (filter !== "all") q.set("filter", filter); // "all" is the default, so it stays out of the address.
  if (vs !== "myr") q.set("vs", vs);
  const s = q.toString();
  return `/market${s ? `?${s}` : ""}`;
}

/** Where the Market list remembers its address for this tab, so a coin page's Back returns to it. */
export const MARKET_LIST_KEY = "splashz-market-list";

/**
 * Back from a coin page: the list and filter the person came from (its saved
 * query string, read leniently), in the unit the coin page shows now.
 */
export function marketBackHref(savedSearch: string | null | undefined, vs: Vs): string {
  const q = new URLSearchParams(savedSearch ?? "");
  return marketListHref(parseSegment(q.get("segment")), vs, parseCoinFilter(q.get("filter")));
}

/** Old range names still accepted in links and API calls. */
const LEGACY_RANGES: Readonly<Record<string, Range>> = { "24H": "1D", max: "MAX", Max: "MAX" };

/* ----------------------------------------------------------------- schemas */

export const segmentSchema = z.enum(SEGMENTS);
export const vsSchema = z.enum(VS);
export const rangeSchema = z.preprocess((v) => (typeof v === "string" && Object.hasOwn(LEGACY_RANGES, v) ? LEGACY_RANGES[v] : v), z.enum(RANGES));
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

/** Candles for a coin: same inputs as the coin page. */
export const candleQuerySchema = coinQuerySchema;

/** Read a query value that may be missing or repeated. */
export function param(v: string | string[] | null | undefined): string | undefined {
  if (Array.isArray(v)) return v[0];
  return v ?? undefined;
}

export function parseSegment(v: string | string[] | null | undefined): Segment {
  const r = segmentSchema.safeParse(param(v));
  return r.success ? r.data : "top";
}

/**
 * The Coins list opens unfiltered. It used to open on Shariah, which quietly
 * hid most of the market from anyone who had not asked it to: the screening is
 * something you choose, not the shape of the market.
 */
export function parseCoinFilter(v: string | string[] | null | undefined): CoinFilter {
  const r = z.enum(COIN_FILTERS).safeParse(param(v));
  return r.success ? r.data : "all";
}

export function parseVs(v: string | string[] | null | undefined): Vs {
  const r = vsSchema.safeParse(param(v));
  return r.success ? r.data : "myr";
}

export function parseRange(v: string | string[] | null | undefined): Range {
  const r = rangeSchema.safeParse(param(v));
  return r.success ? r.data : "7D";
}

/**
 * CoinGecko `/coins/markets` path for a segment. `precision=full`: without it
 * CoinGecko rounds RM prices (USDT came back as RM 4.18), which would blur the
 * US$ figures and peg checks worked out from them. The Coins list asks for
 * every Hata and Luno coin by id in one call (fewer than 250 of them).
 */
export function marketsPath(segment: Segment, vs: Vs, perPage = 20): string {
  const cat = SEGMENT_INFO[segment].category;
  const pick = segment === "top" ? `&ids=${COIN_LIST_IDS.join(",")}` : cat ? `&category=${cat}` : "";
  const size = segment === "top" ? 250 : perPage;
  return (
    `/coins/markets?vs_currency=${vs}&order=market_cap_desc&per_page=${size}&page=1` +
    `&sparkline=true&price_change_percentage=24h&precision=full${pick}`
  );
}

/* ------------------------------------------------------------ watch / perps */

/**
 * Tokenized stocks (xStocks). The SC-registered exchanges don't list them, so
 * the only buy option is Jupiter, which decides where they're available. With
 * no verified Solana mint they stay watch-only.
 */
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

/** Hata, the SC-registered exchange people top up from in RM. */
export const HATA: Exchange = EXCHANGES[0]!;

/** Use the env sign-up link only if it's a plain https URL; else Hata's home page. */
export function hataUrl(envUrl: string | null | undefined): string {
  if (envUrl && /^https:\/\/[^\s"'<>]+$/.test(envUrl)) {
    try {
      return new URL(envUrl).protocol === "https:" ? envUrl : HATA.url;
    } catch {
      return HATA.url;
    }
  }
  return HATA.url;
}

/* ----------------------------------------------------------------- Jupiter */

/** Cache for a coin's Solana mint from CoinGecko: mints don't change. */
export const MINT_TTL_MS = 6 * 60 * 60 * 1000;
/** Market lists and coin rows: a little longer than the app default, for the keyless limit. */
export const LIST_TTL_MS = 60_000;

/**
 * jup.ag's swap page reads `?sell=<mint>&buy=<mint>` and loads both tokens by
 * mint (checked on jup.ag/swap on 5 Dec 2026: the page's server state keys the
 * route by {"sell","buy"} and resolves the tokens from the mints).
 */
export const JUPITER_SWAP_URL = "https://jup.ag/swap";
/** Wrapped SOL: what you'd sell to buy USDC itself. */
export const SOL_MINT = "So11111111111111111111111111111111111111112";

const MAINNET_TOKENS = tokensFor("mainnet-beta");
const USDC_MINT = MAINNET_TOKENS.find((t) => t.symbol === "USDC")!.mint;

/** CoinGecko ids of the tokens Splash itself uses, and their known mainnet mints. */
export const KNOWN_MINTS: Readonly<Record<string, string>> = {
  "usd-coin": USDC_MINT,
  tether: MAINNET_TOKENS.find((t) => t.symbol === "USDT")!.mint,
  [MYRC_ID]: MAINNET_TOKENS.find((t) => t.symbol === "MYRC")!.mint,
};

/** A Solana address: base58, 32–44 characters. */
export function isSolanaAddress(s: unknown): s is string {
  return typeof s === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
}

export interface CgCoinPlatforms {
  id?: string;
  platforms?: Record<string, string | null> | null;
  detail_platforms?: Record<string, { contract_address?: string | null } | null> | null;
}

/**
 * The Solana mint CoinGecko lists for a coin, or null. Refuses anything it
 * can't vouch for: a malformed address, `platforms` and `detail_platforms`
 * disagreeing, a known Splash token (USDC, USDT, MYRC) whose mint isn't the
 * one Splash uses, or another coin claiming one of those mints.
 */
export function solanaMintFrom(id: string, coin: CgCoinPlatforms | null | undefined): string | null {
  if (!coin || (coin.id !== undefined && coin.id !== id)) return null;
  const a = coin.platforms?.solana ?? null;
  const b = coin.detail_platforms?.solana?.contract_address ?? null;
  const mint = a || b;
  if (!isSolanaAddress(mint)) return null;
  if (a && b && a !== b) return null;
  const known = KNOWN_MINTS[id];
  if (known !== undefined) return mint === known ? mint : null;
  if (Object.values(KNOWN_MINTS).includes(mint)) return null;
  return mint;
}

/** Buy a token on jup.ag with USDC (or with SOL, when the token is USDC). Null for a bad mint. */
export function jupiterBuyUrl(mint: string): string | null {
  if (!isSolanaAddress(mint)) return null;
  const sell = mint === USDC_MINT ? SOL_MINT : USDC_MINT;
  return `${JUPITER_SWAP_URL}?sell=${sell}&buy=${mint}`;
}

/* -------------------------------------------------------------------- FX */

/**
 * CoinGecko's own US$/RM rate, read from a dollar stablecoin's price in both
 * (CoinGecko prices every currency from US$ at its exchange rate, so RM ÷ US$
 * for the same coin is that rate). It's the fiat rate, not "1 USDC = 1 US$":
 * a de-pegged USDC still converts to its real US$ price.
 */
export interface UsdFx {
  /** RM per US$1. Display only. */
  myrPerUsd: number;
  /** How much the RM-per-US$ rate moved over 24h, as a fraction, or null. */
  change24h: number | null;
}

type SimplePriceRow = { usd?: number; myr?: number; usd_24h_change?: number | null; myr_24h_change?: number | null };

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

export function usdFxFrom(prices: Record<string, SimplePriceRow | undefined> | null | undefined): UsdFx | null {
  for (const id of ["usd-coin", "tether"]) {
    const r = prices?.[id];
    if (!r || !finite(r.usd) || !finite(r.myr) || r.usd <= 0 || r.myr <= 0) continue;
    const rate = r.myr / r.usd;
    // Ringgit has never been outside this band; anything else is a bad answer.
    if (rate < 1 || rate > 20) continue;
    const change =
      finite(r.myr_24h_change) && finite(r.usd_24h_change) && r.usd_24h_change > -100
        ? (1 + r.myr_24h_change / 100) / (1 + r.usd_24h_change / 100) - 1
        : null;
    return { myrPerUsd: rate, change24h: change };
  }
  return null;
}

/** An RM figure in US$. Display only. */
export function myrToUsd(n: number | null, fx: UsdFx): number | null {
  return n === null || !Number.isFinite(n) ? null : n / fx.myrPerUsd;
}

/**
 * A 24h % change measured in RM, re-measured in US$: take out the ringgit's
 * own move. Null if the rate's move is unknown, rather than a wrong number.
 */
export function changeInUsd(pctMyr: number | null, fx: UsdFx): number | null {
  if (pctMyr === null || !Number.isFinite(pctMyr) || fx.change24h === null) return null;
  return ((1 + pctMyr / 100) / (1 + fx.change24h) - 1) * 100;
}

/* -------------------------------------------------------------- formatting */

/** Thousands and decimal separators: "1,234.56" (en-MY style) or "1.234,56" (id-ID, rupiah). */
interface Seps {
  group: string;
  decimal: string;
}
const EN: Seps = { group: ",", decimal: "." };
const ID: Seps = { group: ".", decimal: "," };

function sepsFor(vs: Vs): Seps {
  return vs === "idr" ? ID : EN;
}

function group(digits: string, sep = ","): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

/** Fixed decimals with thousands separators, no locale surprises. */
function fixed(n: number, decimals: number, seps: Seps = EN): string {
  const s = Math.abs(n).toFixed(decimals);
  const [whole = "0", frac] = s.split(".");
  return `${group(whole, seps.group)}${frac ? `${seps.decimal}${frac}` : ""}`;
}

/** How many decimals a price needs: 2 above 1, 4 above 0.01, else 4 significant digits. */
export function priceDecimals(n: number): number {
  const a = Math.abs(n);
  if (a >= 1 || a === 0) return 2;
  if (a >= 0.01) return 4;
  return Math.min(12, -Math.floor(Math.log10(a)) + 3);
}

/**
 * Rupiah decimals: none from Rp 100 up (Rp 804.053.092), 2 from Rp 1, and
 * enough for 4 significant digits below that (Rp 0,0001234).
 */
export function idrDecimals(n: number): number {
  const a = Math.abs(n);
  if (a >= 100 || a === 0) return 0;
  return priceDecimals(n);
}

const PREFIX: Record<Vs, string> = {
  myr: "RM ",
  usd: "US$",
  idr: "Rp ",
  sgd: "S$",
  php: "\u20B1",
  thb: "\u0E3F",
  vnd: "\u20AB",
  eur: "\u20AC",
  gbp: "\u00A3",
  aud: "A$",
  cad: "C$",
  ngn: "\u20A6",
};

export function currencyPrefix(vs: Vs): string {
  return PREFIX[vs];
}

/** A price as a bare number in the unit's style, no prefix: "278.13", "804.053.092". Display only. */
export function formatNumber(n: number | null | undefined, vs: Vs): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  // Rupiah and dong are written without decimals once the number is big.
  const d = vs === "idr" || vs === "vnd" ? idrDecimals(n) : priceDecimals(n);
  return `${n < 0 ? "-" : ""}${fixed(n, d, sepsFor(vs))}`;
}

/**
 * A number for the chart's axis and crosshair readout: whole units from
 * 1,000 up ("176,933", "790.091.059"), else the usual price decimals. Display only.
 */
export function formatChartNumber(n: number | null | undefined, vs: Vs): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  if (Math.abs(n) >= 1000) return `${n < 0 ? "-" : ""}${fixed(n, 0, sepsFor(vs))}`;
  return formatNumber(n, vs);
}

/** "RM 278.13", "US$0.8239", "US$0.000002016", "Rp 804.053.092". Display only. */
export function formatPrice(n: number | null | undefined, vs: Vs): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  return `${n < 0 ? "-" : ""}${currencyPrefix(vs)}${formatNumber(Math.abs(n), vs)}`;
}

/**
 * "RM 39.13B", "US$7.16B", "RM 812.40M". Rupiah uses Indonesian short scales
 * as Indonesian apps do: "Rp 1.234,56 T" (triliun), "Rp 812,40 M" (miliar),
 * "Rp 12,30 jt" (juta), "Rp 950 rb" (ribu). Display only.
 */
export function formatCompact(n: number | null | undefined, vs: Vs): string {
  if (n === null || n === undefined || !Number.isFinite(n) || n < 0) return "–";
  if (vs === "idr") {
    const units: Array<[number, string]> = [
      [1e12, " T"],
      [1e9, " M"],
      [1e6, " jt"],
    ];
    for (const [size, suffix] of units) {
      if (n >= size) return `Rp ${fixed(n / size, 2, ID)}${suffix}`;
    }
    return `Rp ${fixed(n, 0, ID)}`;
  }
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

/** A coin count, compact: "19.97M", "21M", "1.23B"; "∞" when there's no cap. */
export function formatSupply(n: number | null | undefined, infinite = false): string {
  if (infinite) return "∞";
  if (n === null || n === undefined || !Number.isFinite(n) || n < 0) return "–";
  const units: Array<[number, string]> = [
    [1e12, "T"],
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ];
  for (const [size, suffix] of units) {
    if (n >= size) return `${trimZeros(fixed(n / size, 2))}${suffix}`;
  }
  return trimZeros(fixed(n, 2));
}

function trimZeros(s: string): string {
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

/** "+2.6%", "−1.1%" (a real minus sign), "0.0%"; null shows a dash. */
export function formatPct(pct: number | null | undefined, decimals = 1): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return "–";
  const r = Number(pct.toFixed(decimals));
  if (r === 0) return `${(0).toFixed(decimals)}%`;
  return `${r > 0 ? "+" : "−"}${fixed(Math.abs(r), decimals)}%`;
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

/**
 * The rows a search box should show. Client-side over rows already fetched:
 * CoinGecko is not asked again, so typing costs nothing and the as-of time
 * on screen stays true for every row.
 *
 * Haystack is the symbol and the name only - the two things on the row. The
 * CoinGecko id is deliberately left out: ids carry other coins' names inside
 * them (jupiter-exchange-solana), so searching "sol" would turn up Jupiter.
 * A renamed coin is still found, because the name keeps its old ticker
 * ("POL (ex-MATIC)"). An empty or blank query means no filter at all.
 */
export function matchCoins<T extends { symbol: string; name: string }>(rows: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((r) => `${r.symbol}\n${r.name}`.toLowerCase().includes(q));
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
  price: number;
  change24h: number | null;
  marketCap: number | null;
  volume24h: number | null;
  fdv: number | null;
  /** True when there's no way to buy shown: a tokenized stock with no verified Solana mint. */
  watchOnly: boolean;
  /** A tokenized stock (xStocks). */
  stock?: boolean;
  /** Buy on jup.ag, when CoinGecko lists a Solana mint we can vouch for. */
  jupiter?: { mint: string; url: string } | null;
  perps: boolean;
  /** Stats, description and links from CoinGecko's coin page, or null if that call failed. */
  profile: CoinProfile | null;
  /**
   * Shariah status: only ever the SC Shariah Advisory Council's own ruling
   * (coin-listings), never Splash's. `ruling` is null when the SC has none,
   * which isn't a verdict. `enabled` is SHARIAH_SCREENING_ENABLED, the kill
   * switch: when false, nothing about Shariah is shown and `ruling` is null.
   */
  shariah: ShariahStatus;
  asOf: string;
  stale: boolean;
  source: "CoinGecko";
}

export interface ShariahStatus {
  enabled: boolean;
  ruling: ShariahRuling | null;
}

export interface CoinStats {
  high24h: number | null;
  low24h: number | null;
  circulating: number | null;
  total: number | null;
  max: number | null;
  /** CoinGecko's `max_supply_infinite`: no cap at all (shown as ∞). */
  maxInfinite: boolean;
  ath: number | null;
  /** ISO time of the all-time high. */
  athDate: string | null;
  /** % from the all-time high to now (negative below it). */
  athChangePct: number | null;
  atl: number | null;
  atlDate: string | null;
  atlChangePct: number | null;
}

export interface CoinProfile {
  /** CoinGecko's English description as plain text: tags and links stripped. Null if none. */
  description: string | null;
  /** The first few CoinGecko categories. */
  categories: string[];
  /** "2009-01-03", when CoinGecko has one. */
  genesisDate: string | null;
  hashingAlgorithm: string | null;
  /** http(s) only; anything else is dropped. */
  links: { homepage: string | null; whitepaper: string | null; explorer: string | null };
  /** In the unit asked for, straight from CoinGecko's market data for that currency. */
  stats: CoinStats;
}

export interface Candle {
  /** Open time of the candle, ms since epoch (CoinGecko stamps the close; we shift by one interval). */
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  /** CoinGecko's 24h trading volume as of this candle's close, or null if none fell in it. */
  v: number | null;
}

export interface CandlesResponse {
  id: string;
  vs: Vs;
  range: Range;
  /** Candle length in ms (30 min, 1 h, 4 h, 1 day or 4 days). */
  intervalMs: number;
  candles: Candle[];
  /** % from the first open to the last close, or null. */
  change: number | null;
  asOf: string;
  stale: boolean;
  source: "CoinGecko";
}
