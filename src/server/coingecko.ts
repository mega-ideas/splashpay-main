import "server-only";
import { serverEnv } from "@/server/env";
import { RATE_SCALE, deviationBps, priceToFixed } from "@/lib/money";

// CoinGecko is the price source for every RM figure in the app (spec 6).
// Server-side cache of 45 s and a last-good fallback with its timestamp, so a
// rate-limit or outage never blanks a screen and never invents a price.
//
// Without COINGECKO_API_KEY this calls the keyless public API, which rate-limits
// hard (HTTP 429). After a 429 every path backs off for a while instead of
// asking again: callers get the last good value (marked stale) or a clear
// "unavailable", and CoinGecko gets room to breathe. No retries.

const CACHE_MS = 45_000;
const TIMEOUT_MS = 6_000;
/** Back-off after a 429 when CoinGecko sends no usable Retry-After. */
const COOL_DEFAULT_MS = 30_000;
const COOL_MAX_MS = 60_000;

function base() {
  const env = serverEnv();
  return env.COINGECKO_API_PLAN === "pro"
    ? { url: "https://pro-api.coingecko.com/api/v3", header: "x-cg-pro-api-key" }
    : { url: "https://api.coingecko.com/api/v3", header: "x-cg-demo-api-key" };
}

interface Entry<T> {
  value: T;
  at: number;
}
const cache = new Map<string, Entry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();
/** No calls to CoinGecko before this time (ms), after a 429. */
let coolUntil = 0;

export interface Fetched<T> {
  value: T;
  /** When CoinGecko produced this value. */
  asOf: Date;
  /** True when the fresh call failed and this is the last good value. */
  stale: boolean;
}

export class PriceUnavailableError extends Error {}

/** How long to back off after a 429, from Retry-After (seconds) if it's sane. */
export function coolDownMs(retryAfter: string | null): number {
  const s = retryAfter !== null && /^\d{1,4}$/.test(retryAfter.trim()) ? Number(retryAfter.trim()) * 1000 : NaN;
  if (!Number.isFinite(s) || s <= 0) return COOL_DEFAULT_MS;
  return Math.min(Math.max(s, 5_000), COOL_MAX_MS);
}

export interface CgFetchOptions {
  /** How long a good answer counts as fresh. Default 45 s. */
  ttlMs?: number;
}

/**
 * GET a CoinGecko API path (from "/", e.g. "/coins/markets?..."), with the
 * shared cache (45 s unless `ttlMs` says otherwise), in-flight de-duplication,
 * a back-off after 429s and the last-good fallback. Other server modules
 * (Market, peg checks) build on this instead of calling CoinGecko themselves,
 * so the key header and limits live in one place.
 */
export async function cgFetch<T>(path: string, opts: CgFetchOptions = {}): Promise<Fetched<T>> {
  const ttl = opts.ttlMs ?? CACHE_MS;
  const hit = cache.get(path) as Entry<T> | undefined;
  if (hit && Date.now() - hit.at < ttl) return { value: hit.value, asOf: new Date(hit.at), stale: false };

  if (Date.now() < coolUntil) {
    if (hit) return { value: hit.value, asOf: new Date(hit.at), stale: true };
    throw new PriceUnavailableError("CoinGecko rate limit");
  }

  let p = inflight.get(path) as Promise<T> | undefined;
  if (!p) {
    p = (async () => {
      const { url, header } = base();
      const key = serverEnv().COINGECKO_API_KEY;
      const res = await fetch(`${url}${path}`, {
        headers: { accept: "application/json", ...(key ? { [header]: key } : {}) },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
      if (res.status === 429) coolUntil = Date.now() + coolDownMs(res.headers.get("retry-after"));
      if (!res.ok) throw new Error(`CoinGecko ${res.status}`);
      return (await res.json()) as T;
    })();
    inflight.set(path, p);
  }
  try {
    const value = await p;
    cache.set(path, { value, at: Date.now() });
    return { value, asOf: new Date(), stale: false };
  } catch (e) {
    if (hit) return { value: hit.value, asOf: new Date(hit.at), stale: true };
    throw new PriceUnavailableError(e instanceof Error ? e.message : "CoinGecko unavailable");
  } finally {
    inflight.delete(path);
  }
}

/**
 * The last good answer for a path, without calling CoinGecko. `fresh` says
 * whether it's younger than `ttlMs`. Market uses this to reuse a list row for
 * a coin page instead of asking again.
 */
export function cgPeek<T>(path: string, ttlMs = CACHE_MS): { value: T; asOf: Date; fresh: boolean } | null {
  const hit = cache.get(path) as Entry<T> | undefined;
  if (!hit) return null;
  return { value: hit.value, asOf: new Date(hit.at), fresh: Date.now() - hit.at < ttlMs };
}

export const COINGECKO_IDS = { USDC: "usd-coin", USDT: "tether" } as const;

export interface FxSnapshot {
  /** MYR per 1 USDC, fixed point 1e8. */
  myrPerUsdc: bigint;
  /** MYR per 1 USDT, fixed point 1e8. */
  myrPerUsdt: bigint;
  /** USDC's USD price deviation from $1, in bps. */
  usdcPegBps: number;
  usdtPegBps: number;
  asOf: Date;
  stale: boolean;
}

type SimplePrice = Record<string, { usd?: number; myr?: number; last_updated_at?: number }>;

/**
 * USDC and USDT in US$ and RM, with 24h changes. One cached call shared by
 * getFx (checkout, balances) and Market, which reads CoinGecko's US$/RM rate
 * from it to show US$ without asking for every list twice.
 */
export const FX_PATH = `/simple/price?ids=${COINGECKO_IDS.USDC},${COINGECKO_IDS.USDT}&vs_currencies=usd,myr&include_last_updated_at=true&include_24hr_change=true&precision=full`;

export async function getFx(): Promise<FxSnapshot> {
  const r = await cgFetch<SimplePrice>(FX_PATH);
  const usdc = r.value[COINGECKO_IDS.USDC];
  const usdt = r.value[COINGECKO_IDS.USDT];
  if (!usdc?.myr || !usdc.usd || !usdt?.myr || !usdt.usd) throw new PriceUnavailableError("CoinGecko returned no MYR price");
  const updated = usdc.last_updated_at ? new Date(usdc.last_updated_at * 1000) : r.asOf;
  return {
    myrPerUsdc: priceToFixed(usdc.myr),
    myrPerUsdt: priceToFixed(usdt.myr),
    usdcPegBps: deviationBps(priceToFixed(usdc.usd), RATE_SCALE),
    usdtPegBps: deviationBps(priceToFixed(usdt.usd), RATE_SCALE),
    asOf: updated < r.asOf ? updated : r.asOf,
    stale: r.stale,
  };
}

export interface TokenPeg {
  /** Token price in MYR, fixed point 1e8, or null if CoinGecko has none. */
  myr: bigint | null;
  pegBps: number | null;
  asOf: Date;
  stale: boolean;
}

/** Price of a Solana token by mint, for the MYRC peg check. */
export async function getSolanaTokenMyr(mint: string): Promise<TokenPeg> {
  const r = await cgFetch<Record<string, { myr?: number }>>(
    `/simple/token_price/solana?contract_addresses=${encodeURIComponent(mint)}&vs_currencies=myr`,
  );
  const row = r.value[mint] ?? r.value[mint.toLowerCase()];
  if (!row?.myr) return { myr: null, pegBps: null, asOf: r.asOf, stale: r.stale };
  const myr = priceToFixed(row.myr);
  return { myr, pegBps: deviationBps(myr, RATE_SCALE), asOf: r.asOf, stale: r.stale };
}

interface OnchainToken {
  data?: {
    attributes?: {
      total_reserve_in_usd?: string | null;
      name?: string | null;
      symbol?: string | null;
      decimals?: number | null;
      image_url?: string | null;
      price_usd?: string | null;
    };
  };
}

export interface SolanaTokenMeta {
  name: string | null;
  symbol: string | null;
  /** The mint's own decimals, so a held balance can be read without a second call. */
  decimals: number | null;
  /** Price in US dollars, or null when CoinGecko has none. */
  priceUsd: number | null;
  /** Coin image from CoinGecko, loaded at runtime (no bundled logos). */
  imageUrl: string | null;
  /** Total DEX reserve in whole US dollars. */
  liquidityUsd: bigint | null;
  asOf: Date;
  stale: boolean;
}

/** Name, symbol, image and DEX liquidity of any Solana token, from CoinGecko on-chain data. */
export async function getSolanaTokenMeta(mint: string): Promise<SolanaTokenMeta> {
  const r = await cgFetch<OnchainToken>(`/onchain/networks/solana/tokens/${encodeURIComponent(mint)}`);
  const a = r.value.data?.attributes ?? {};
  const raw = a.total_reserve_in_usd;
  // Only CoinGecko's own image hosts (next.config remotePatterns).
  const image = a.image_url && /^https:\/\/(coin-images|assets)\.coingecko\.com\//.test(a.image_url) && !a.image_url.includes("missing") ? a.image_url : null;
  return {
    name: a.name?.slice(0, 40) ?? null,
    symbol: a.symbol?.slice(0, 12) ?? null,
    decimals: typeof a.decimals === "number" && a.decimals >= 0 && a.decimals <= 18 ? a.decimals : null,
    priceUsd: a.price_usd && Number.isFinite(Number(a.price_usd)) ? Number(a.price_usd) : null,
    imageUrl: image,
    liquidityUsd: raw && /^\d+(\.\d+)?$/.test(raw) ? BigInt(raw.split(".")[0]!) : null,
    asOf: r.asOf,
    stale: r.stale,
  };
}

/** Total DEX reserve for a Solana token in whole US dollars, from CoinGecko on-chain data. */
export async function getSolanaTokenLiquidityUsd(mint: string): Promise<{ usd: bigint | null; asOf: Date; stale: boolean }> {
  try {
    const r = await cgFetch<OnchainToken>(`/onchain/networks/solana/tokens/${encodeURIComponent(mint)}`);
    const raw = r.value.data?.attributes?.total_reserve_in_usd;
    if (!raw || !/^\d+(\.\d+)?$/.test(raw)) return { usd: null, asOf: r.asOf, stale: r.stale };
    return { usd: BigInt(raw.split(".")[0]!), asOf: r.asOf, stale: r.stale };
  } catch {
    return { usd: null, asOf: new Date(), stale: true };
  }
}

export interface MarketCoin {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  price_change_percentage_24h: number | null;
  market_cap: number | null;
}

/** Coin images and prices for badges and Market (images load at runtime, never bundled). */
export async function getMarkets(ids: string[], vs = "myr"): Promise<Fetched<MarketCoin[]>> {
  return cgFetch<MarketCoin[]>(
    `/coins/markets?vs_currency=${vs}&ids=${ids.map(encodeURIComponent).join(",")}&order=market_cap_desc&per_page=50&page=1`,
  );
}

/** For tests only. */
export function __resetCoinGeckoCache() {
  cache.clear();
  inflight.clear();
  coolUntil = 0;
}
