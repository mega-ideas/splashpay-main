import "server-only";
import { FX_PATH, cgFetch, cgPeek, type Fetched } from "@/server/coingecko";
import { serverEnv } from "@/server/env";
import { ApiError } from "@/server/errors";
import { buildCandles, candleQuery, candlesChange, inferIntervalMs, parseOhlc, parseVolumes } from "@/lib/candles";
import { shariahRuling } from "@/lib/coin-listings";
import { profileFrom, type CgCoinFull } from "@/lib/coin-profile";
import {
  LIST_TTL_MS,
  MINT_TTL_MS,
  MYRC_ID,
  SEGMENTS,
  USD_STABLE_IDS,
  changeInUsd,
  downsample,
  hasPerps,
  isWatchOnly,
  jupiterBuyUrl,
  marketsPath,
  myrToUsd,
  pegStatus,
  solanaMintFrom,
  usdFxFrom,
  type CandlesResponse,
  type CgCoinPlatforms,
  type CoinDetailResponse,
  type MarketListResponse,
  type MarketRow,
  type Range,
  type Segment,
  type UsdFx,
  type Vs,
} from "@/lib/market";

// Market data from CoinGecko (spec 6: `/coins/markets` with categories,
// `/coins/{id}`, `/coins/{id}/ohlc` and `/market_chart`). Everything goes
// through `cgFetch`, so the cache,
// 429 back-off and last-good fallback are shared with the rest of the app.
// Display only: none of these numbers ever feed a transaction.
//
// Lists are fetched once, in RM, and shown in US$ by dividing by CoinGecko's
// own US$/RM rate (from the USDC/USDT price call the app already makes for
// checkout). So the RM/US$ switch never costs a CoinGecko call, US$ works
// whenever RM does, and the RM figures are exactly CoinGecko's. If the rate
// isn't available, US$ is asked for directly. Rupiah lists are asked for in
// IDR directly (no rupiah rate is fetched for checkout). Charts and stats like
// the all-time high are fetched in the unit shown: old prices must use old
// exchange rates.

interface CgMarket {
  id: string;
  symbol: string;
  name: string;
  image?: string | null;
  current_price: number | null;
  market_cap?: number | null;
  market_cap_rank?: number | null;
  fully_diluted_valuation?: number | null;
  total_volume?: number | null;
  price_change_percentage_24h?: number | null;
  sparkline_in_7d?: { price?: number[] } | null;
}

const SPARK_POINTS = 40;
/** The coin's profile (stats, description, links): it changes slowly. */
export const PROFILE_TTL_MS = 5 * 60_000;

/** Only CoinGecko's own image hosts (next.config remotePatterns), never a placeholder. */
export function safeImage(url: string | null | undefined): string | null {
  if (!url || !/^https:\/\/(coin-images|assets)\.coingecko\.com\//.test(url) || url.includes("missing")) return null;
  return url;
}

function num(n: unknown): number | null {
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function toRow(c: CgMarket): MarketRow | null {
  const price = num(c.current_price);
  if (price === null || typeof c.id !== "string" || typeof c.symbol !== "string") return null;
  const spark = (c.sparkline_in_7d?.price ?? []).filter((n): n is number => num(n) !== null);
  return {
    id: c.id,
    symbol: c.symbol.toUpperCase().slice(0, 12),
    name: String(c.name ?? c.symbol).slice(0, 60),
    image: safeImage(c.image),
    price,
    change24h: num(c.price_change_percentage_24h),
    rank: num(c.market_cap_rank),
    spark: downsample(spark, SPARK_POINTS),
    peg: null,
  };
}

/** The older of two timestamps: a screen is only as fresh as its oldest price. */
function older(a: Date, b: Date): Date {
  return a < b ? a : b;
}

const MYRC_PATH = `/coins/markets?vs_currency=myr&ids=${MYRC_ID}&sparkline=true&precision=full`;

function coinPath(id: string, vs: Vs): string {
  return `/coins/markets?vs_currency=${vs}&ids=${encodeURIComponent(id)}&price_change_percentage=24h&precision=full`;
}

/** Everything but tickers, community and developer data: stats in every currency, description, links. */
export function profilePath(id: string): string {
  return `/coins/${encodeURIComponent(id)}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`;
}

function platformsPath(id: string): string {
  return `/coins/${encodeURIComponent(id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`;
}

/** CoinGecko's US$/RM rate, or null if it can't be had right now. */
async function usdFx(): Promise<Fetched<UsdFx> | null> {
  try {
    const r = await cgFetch<Parameters<typeof usdFxFrom>[0]>(FX_PATH);
    const fx = usdFxFrom(r.value);
    return fx ? { value: fx, asOf: r.asOf, stale: r.stale } : null;
  } catch {
    return null;
  }
}

function rowToUsd(row: MarketRow, fx: UsdFx): MarketRow {
  return { ...row, price: row.price / fx.myrPerUsd, change24h: changeInUsd(row.change24h, fx) };
}

function rows(value: unknown): MarketRow[] {
  if (!Array.isArray(value)) throw new ApiError(502, "CoinGecko sent something we didn't expect. Try again in a minute.");
  return (value as CgMarket[]).map(toRow).filter((x): x is MarketRow => x !== null);
}

/** One Market list: Coins (everything on Hata or Luno), the Solana ecosystem, tokenized stocks or stablecoins. */
export async function getMarketList(segment: Segment, vs: Vs): Promise<MarketListResponse> {
  if (vs !== "myr" && vs !== "usd") return getDirectList(segment, vs);
  const r = await cgFetch<CgMarket[]>(marketsPath(segment, "myr"), { ttlMs: LIST_TTL_MS });
  let list = rows(r.value);
  let asOf = r.asOf;
  let stale = r.stale;

  const fx = vs === "usd" || segment === "stable" ? await usdFx() : null;
  // RM per US$ for the peg check below; set when the RM list's US$ is known.
  let usdOf: (row: MarketRow) => number | null = () => null;

  if (vs === "usd") {
    if (fx) {
      list = list.map((row) => rowToUsd(row, fx.value));
      usdOf = (row) => row.price;
      asOf = older(asOf, fx.asOf);
      stale = stale || fx.stale;
    } else {
      // No rate right now: ask CoinGecko for the US$ list itself.
      const u = await cgFetch<CgMarket[]>(marketsPath(segment, "usd"), { ttlMs: LIST_TTL_MS });
      list = rows(u.value);
      usdOf = (row) => row.price;
      asOf = u.asOf;
      stale = u.stale;
    }
  } else if (fx) {
    usdOf = (row) => myrToUsd(row.price, fx.value);
  }

  if (segment === "stable") {
    // Dollar coins are peg-checked on their US$ price (the rate is the fiat
    // rate, so a real de-peg still shows); MYRC on its RM price.
    let pegUsed = false;
    list = list.map((row) => {
      if (!(USD_STABLE_IDS as readonly string[]).includes(row.id)) return row;
      const p = usdOf(row);
      const status = p === null ? null : pegStatus(p);
      if (!status || p === null) return row;
      pegUsed = true;
      return { ...row, peg: { status, against: "USD" as const, price: p } };
    });
    if (pegUsed && fx && vs === "myr") {
      asOf = older(asOf, fx.asOf);
      stale = stale || fx.stale;
    }
    const myrc = await cgFetch<CgMarket[]>(MYRC_PATH, { ttlMs: LIST_TTL_MS }).catch(() => null);
    const m = Array.isArray(myrc?.value) ? myrc.value[0] : undefined;
    const myrcRow = m ? toRow(m) : null;
    if (myrc && myrcRow) {
      // MYRC is priced in RM whichever unit the list shows: its peg is RM 1.
      const status = pegStatus(myrcRow.price);
      list = [{ ...myrcRow, peg: status ? { status, against: "MYR", price: myrcRow.price } : null }, ...list.filter((x) => x.id !== MYRC_ID)];
      asOf = older(asOf, myrc.asOf);
      stale = stale || myrc.stale;
    }
  }

  return { segment, vs, rows: list, asOf: asOf.toISOString(), stale, source: "CoinGecko" };
}

/**
 * A list in rupiah, Singapore dollars, pesos or baht, asked for in that unit.
 * Stablecoin peg checks are the RM list's (worked out on each coin's US$
 * price, or RM 1 for MYRC), so a peg reads the same whatever unit is shown;
 * MYRC stays in RM.
 */
async function getDirectList(segment: Segment, vs: Exclude<Vs, "myr" | "usd">): Promise<MarketListResponse> {
  const r = await cgFetch<CgMarket[]>(marketsPath(segment, vs), { ttlMs: LIST_TTL_MS });
  let list = rows(r.value);
  let asOf = r.asOf;
  let stale = r.stale;
  if (segment === "stable") {
    const rm = await getMarketList("stable", "myr").catch(() => null);
    if (rm) {
      const pegs = new Map(rm.rows.map((x) => [x.id, x.peg] as const));
      list = list.map((row) => ({ ...row, peg: pegs.get(row.id) ?? null }));
      const myrc = rm.rows.find((x) => x.id === MYRC_ID);
      if (myrc) list = [myrc, ...list.filter((x) => x.id !== MYRC_ID)];
      asOf = older(asOf, new Date(rm.asOf));
      stale = stale || rm.stale;
    }
  }
  return { segment, vs, rows: list, asOf: asOf.toISOString(), stale, source: "CoinGecko" };
}

interface Base {
  c: CgMarket;
  asOf: Date;
  stale: boolean;
}

/** A coin's RM row from a list or coin call already in the cache, newest first. */
function peekRow(id: string, freshOnly: boolean): Base | null {
  const paths = [coinPath(id, "myr"), ...SEGMENTS.map((s) => marketsPath(s, "myr")), MYRC_PATH];
  let best: Base | null = null;
  for (const path of paths) {
    const hit = cgPeek<CgMarket[]>(path, LIST_TTL_MS);
    if (!hit || (freshOnly && !hit.fresh) || !Array.isArray(hit.value)) continue;
    const c = hit.value.find((x) => x && x.id === id);
    if (!c || !toRow(c)) continue;
    if (!best || hit.asOf > best.asOf) best = { c, asOf: hit.asOf, stale: !hit.fresh };
  }
  return best;
}

/**
 * The coin's RM row: reuse a fresh list row if Market already has one, else
 * ask CoinGecko, else fall back to the last good row from any list.
 */
async function coinRow(id: string): Promise<Base> {
  const fresh = peekRow(id, true);
  if (fresh) return fresh;
  try {
    const r = await cgFetch<CgMarket[]>(coinPath(id, "myr"), { ttlMs: LIST_TTL_MS });
    const c = Array.isArray(r.value) ? r.value.find((x) => x && x.id === id) : undefined;
    if (!c || !toRow(c)) throw new ApiError(404, "CoinGecko doesn't list that coin.");
    return { c, asOf: r.asOf, stale: r.stale };
  } catch (e) {
    if (e instanceof ApiError) throw e;
    const old = peekRow(id, false);
    if (old) return { ...old, stale: true };
    throw e;
  }
}

/** The Solana mint CoinGecko lists for a coin, checked; null if none or unknown right now. */
export async function getSolanaMint(id: string): Promise<string | null> {
  try {
    const r = await cgFetch<CgCoinPlatforms>(platformsPath(id), { ttlMs: MINT_TTL_MS });
    return solanaMintFrom(id, r.value);
  } catch {
    return null;
  }
}

/**
 * Is Shariah status shown? SHARIAH_SCREENING_ENABLED is a kill switch over the
 * SC Shariah Advisory Council's published rulings: on unless set to "false".
 */
export function shariahEnabled(): boolean {
  return serverEnv().SHARIAH_SCREENING_ENABLED?.trim().toLowerCase() !== "false";
}

/**
 * A coin's Shariah status: the SC Shariah Advisory Council's own ruling, or
 * null when it has none (not a verdict). Splash rates no coins itself. With
 * the switch off, nothing: no ruling and `enabled: false`.
 */
export function shariahScreening(id: string): CoinDetailResponse["shariah"] {
  if (!shariahEnabled()) return { enabled: false, ruling: null };
  return { enabled: true, ruling: shariahRuling(id) };
}

/** The coin's profile in one unit, or null if CoinGecko can't give it right now. */
async function coinProfile(id: string, vs: Vs): Promise<Fetched<CoinDetailResponse["profile"]> | null> {
  try {
    const r = await cgFetch<CgCoinFull>(profilePath(id), { ttlMs: PROFILE_TTL_MS });
    if (!r.value || typeof r.value !== "object" || (r.value.id !== undefined && r.value.id !== id)) return null;
    return { value: profileFrom(r.value, vs), asOf: r.asOf, stale: r.stale };
  } catch {
    return null;
  }
}

/** The coin's row asked for in one unit directly (US$ without a rate, or rupiah). */
async function coinRowIn(id: string, vs: Vs): Promise<Base> {
  const u = await cgFetch<CgMarket[]>(coinPath(id, vs), { ttlMs: LIST_TTL_MS });
  const c = Array.isArray(u.value) ? u.value.find((x) => x && x.id === id) : undefined;
  if (!c || !toRow(c)) throw new ApiError(404, "CoinGecko doesn't list that coin.");
  return { c, asOf: u.asOf, stale: u.stale };
}

/** One coin: price, key stats, profile, and where to buy it. Candles come from getCandles. */
export async function getCoinDetail(id: string, vs: Vs): Promise<CoinDetailResponse> {
  const [base, mint, fx, profile] = await Promise.all([
    coinRow(id),
    getSolanaMint(id),
    vs === "usd" ? usdFx() : Promise.resolve(null),
    coinProfile(id, vs),
  ]);

  const c = base.c;
  let asOf = base.asOf;
  let stale = base.stale;
  const row = toRow(c)!;
  let price = row.price;
  let change24h = row.change24h;
  let marketCap = num(c.market_cap);
  let volume24h = num(c.total_volume);
  let fdv = num(c.fully_diluted_valuation);

  if (vs === "usd" && fx) {
    price = row.price / fx.value.myrPerUsd;
    change24h = changeInUsd(row.change24h, fx.value);
    marketCap = myrToUsd(marketCap, fx.value);
    volume24h = myrToUsd(volume24h, fx.value);
    fdv = myrToUsd(fdv, fx.value);
    asOf = older(asOf, fx.asOf);
    stale = stale || fx.stale;
  } else if (vs !== "myr") {
    // Rupiah, S$, pesos, baht, or US$ with no rate right now: ask CoinGecko for the coin in that unit.
    const u = await coinRowIn(id, vs);
    const ru = toRow(u.c)!;
    price = ru.price;
    change24h = ru.change24h;
    marketCap = num(u.c.market_cap);
    volume24h = num(u.c.total_volume);
    fdv = num(u.c.fully_diluted_valuation);
    asOf = u.asOf;
    stale = u.stale;
  }

  if (profile) {
    asOf = older(asOf, profile.asOf);
    stale = stale || profile.stale;
  }

  const url = mint ? jupiterBuyUrl(mint) : null;
  const jupiter = mint && url ? { mint, url } : null;
  const stock = isWatchOnly(row.id);

  return {
    id: row.id,
    symbol: row.symbol,
    name: row.name,
    image: row.image,
    rank: row.rank,
    vs,
    price,
    change24h,
    marketCap,
    volume24h,
    fdv,
    watchOnly: stock && !jupiter,
    stock,
    jupiter,
    perps: hasPerps(row.id),
    profile: profile?.value ?? null,
    shariah: shariahScreening(row.id),
    asOf: asOf.toISOString(),
    stale,
    source: "CoinGecko",
  };
}

/** The last good candles per coin, unit and range: `/ohlc/range` paths move with the clock, so cgFetch's own fallback can't find them. */
const lastCandles = new Map<string, CandlesResponse>();
const LAST_CANDLES_MAX = 500;

/**
 * Candles with volume for one coin, unit and range (see candleQuery for the
 * calls per range and plan). Volume is optional: if only that call fails the
 * candles still come back, without it. If the candles can't be had, the last
 * good set is returned marked stale, or CoinGecko's error.
 */
export async function getCandles(id: string, vs: Vs, range: Range): Promise<CandlesResponse> {
  const key = `${id}|${vs}|${range}`;
  const q = candleQuery(id, vs, range, serverEnv().COINGECKO_API_PLAN, Date.now());
  try {
    const [ohlc, volume] = await Promise.all([
      Promise.all(q.ohlc.map((path) => cgFetch<unknown>(path, { ttlMs: q.ttlMs }))),
      cgFetch<unknown>(q.volume, { ttlMs: q.ttlMs }).catch(() => null),
    ]);
    const rowsIn = parseOhlc(...ohlc.map((r) => r.value));
    if (rowsIn.length === 0) {
      // CoinGecko answers an unknown coin's chart with nothing.
      throw new ApiError(404, "CoinGecko has no chart for that coin.");
    }
    const intervalMs = inferIntervalMs(rowsIn.map((r) => r[0]), q.intervalMs);
    const candles = buildCandles(rowsIn, volume ? parseVolumes(volume.value) : [], intervalMs);
    let asOf = ohlc.reduce((a, r) => older(a, r.asOf), new Date());
    let stale = ohlc.some((r) => r.stale);
    if (volume) {
      asOf = older(asOf, volume.asOf);
      stale = stale || volume.stale;
    }
    const out: CandlesResponse = { id, vs, range, intervalMs, candles, change: candlesChange(candles), asOf: asOf.toISOString(), stale, source: "CoinGecko" };
    if (!stale) {
      if (lastCandles.size >= LAST_CANDLES_MAX && !lastCandles.has(key)) lastCandles.delete(lastCandles.keys().next().value!);
      lastCandles.set(key, out);
    }
    return out;
  } catch (e) {
    const old = lastCandles.get(key);
    if (old && !(e instanceof ApiError)) return { ...old, stale: true };
    throw e;
  }
}

/** For tests only. */
export function __resetCandles() {
  lastCandles.clear();
}
