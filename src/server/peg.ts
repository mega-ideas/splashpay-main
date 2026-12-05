import "server-only";
import { cgFetch, type Fetched } from "@/server/coingecko";
import { ApiError } from "@/server/errors";
import { MoneyError, priceToFixed } from "@/lib/money";
import { PEG_BAND_BPS, PEG_DAYS, evaluatePeg, type PegCheck, type PegCurrency } from "@/lib/peg";
import type { TokenSymbol } from "@/lib/solana/tokens";

// Peg check for MYRC, USDC and USDT (spec 6): CoinGecko /simple/price for the
// current price and /coins/{id}/market_chart over 7 days, each in the coin's
// own currency. Every call goes through cgFetch (45 s cache, last-good
// fallback). When CoinGecko can't answer we say so; we never assume 1.00.

interface PegCoin {
  /** CoinGecko coin id. */
  id: string;
  vs: "usd" | "myr";
  peg: PegCurrency;
  /** Mainnet mint, for CoinGecko's by-contract endpoints if the id lookup fails. */
  mint: string;
}

/**
 * MYRC's id is "blox-myrc": the slug of its coingecko.com page (checked
 * 5 Dec 2026). If CoinGecko ever renames it, the by-contract fallback below
 * still finds it by the mainnet mint.
 */
export const PEG_COINS: Record<TokenSymbol, PegCoin> = {
  USDC: { id: "usd-coin", vs: "usd", peg: "USD", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" },
  USDT: { id: "tether", vs: "usd", peg: "USD", mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB" },
  MYRC: { id: "blox-myrc", vs: "myr", peg: "MYR", mint: "myrcAs6bpP2g5oGHZ3qpgrfZQAFkbo9KUHdqYDXMjGv" },
};

export function pegCoin(symbol: string): { symbol: TokenSymbol; coin: PegCoin } {
  const s = symbol.toUpperCase();
  if (!(s in PEG_COINS)) throw new ApiError(404, "No peg check for that coin.");
  return { symbol: s as TokenSymbol, coin: PEG_COINS[s as TokenSymbol] };
}

type SimplePrice = Record<string, Record<string, number | undefined>>;
interface MarketChart {
  prices?: Array<[number, number]>;
}

function toFixed(n: unknown): bigint | null {
  if (typeof n !== "number") return null;
  try {
    return priceToFixed(n);
  } catch (e) {
    if (e instanceof MoneyError) return null;
    throw e;
  }
}

async function firstOk<T>(...calls: Array<() => Promise<T>>): Promise<T | null> {
  for (const call of calls) {
    try {
      return await call();
    } catch {
      /* try the next source */
    }
  }
  return null;
}

/** Turn CoinGecko's [ms, price] pairs into fixed-point prices, oldest first. */
export function chartPrices(chart: MarketChart | null): bigint[] {
  const rows = (chart?.prices ?? []).filter((r) => Array.isArray(r) && typeof r[0] === "number").sort((a, b) => a[0] - b[0]);
  return rows.map((r) => toFixed(r[1])).filter((p): p is bigint => p !== null);
}

export async function getPegCheck(symbol: string): Promise<PegCheck> {
  const { symbol: sym, coin } = pegCoin(symbol);

  const [price, chart] = await Promise.all([
    firstOk<Fetched<SimplePrice>>(
      () => cgFetch<SimplePrice>(`/simple/price?ids=${coin.id}&vs_currencies=${coin.vs}&include_last_updated_at=true`),
      () =>
        cgFetch<SimplePrice>(`/simple/token_price/solana?contract_addresses=${coin.mint}&vs_currencies=${coin.vs}`).then((r) => ({
          ...r,
          // Same shape as /simple/price, keyed by the mint instead of the id.
          value: { [coin.id]: r.value[coin.mint] ?? r.value[coin.mint.toLowerCase()] ?? {} },
        })),
    ),
    firstOk<Fetched<MarketChart>>(
      () => cgFetch<MarketChart>(`/coins/${coin.id}/market_chart?vs_currency=${coin.vs}&days=${PEG_DAYS}`),
      () => cgFetch<MarketChart>(`/coins/solana/contract/${coin.mint}/market_chart?vs_currency=${coin.vs}&days=${PEG_DAYS}`),
    ),
  ]);

  const current = toFixed(price?.value[coin.id]?.[coin.vs]);
  const history = chartPrices(chart?.value ?? null);
  const verdict = evaluatePeg({ history, current });

  let reason: string | null = null;
  if (verdict.status === "unavailable") {
    reason = !price && !chart
      ? "CoinGecko didn't answer, so we can't check the peg right now."
      : history.length === 0
        ? "CoinGecko has no 7-day price history for this coin right now."
        : "Not enough price history from CoinGecko to check the peg.";
  }
  const times = [price?.asOf, chart?.asOf].filter((d): d is Date => Boolean(d));
  const asOf = times.length ? new Date(Math.min(...times.map((d) => d.getTime()))) : null;

  return {
    symbol: sym,
    peg: coin.peg,
    status: verdict.status,
    price: current?.toString() ?? null,
    currentBps: verdict.currentBps,
    maxBps: verdict.maxBps,
    samples: verdict.samples,
    days: PEG_DAYS,
    bandBps: PEG_BAND_BPS,
    series: verdict.series,
    asOf: asOf?.toISOString() ?? null,
    stale: Boolean(price?.stale || chart?.stale),
    reason,
    source: "CoinGecko",
  };
}
