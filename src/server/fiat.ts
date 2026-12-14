import "server-only";
import { cgFetch } from "@/server/coingecko";

/**
 * Cash accounts: what the wallet is worth in ordinary money.
 *
 * Splashz holds no one's pounds. Doing that means a licensed banking
 * partner and a licence of our own, and we have neither, so this is the
 * concept and says so on the screen. What is real is the arithmetic: the
 * rates are live from CoinGecko and the balance is the wallet's actual
 * balance, so the figures move when the money does.
 *
 * The thing deliberately missing is an account number. A virtual IBAN or
 * ACH detail is the one part a person could act on by wiring real money to
 * it, so there isn't one to copy - not even a fake.
 */

export const FIAT_CURRENCIES = [
  { code: "usd", label: "USD", name: "US dollar", symbol: "$" },
  { code: "gbp", label: "GBP", name: "British pound", symbol: "£" },
  { code: "eur", label: "EUR", name: "Euro", symbol: "€" },
  { code: "cad", label: "CAD", name: "Canadian dollar", symbol: "C$" },
  { code: "sgd", label: "SGD", name: "Singapore dollar", symbol: "S$" },
  { code: "aud", label: "AUD", name: "Australian dollar", symbol: "A$" },
] as const;

export type FiatCode = (typeof FIAT_CURRENCIES)[number]["code"];

export interface FiatRate {
  code: FiatCode;
  label: string;
  name: string;
  symbol: string;
  /** Units of this currency per 1 USDC, fixed point 1e8, as a string. */
  perUsdc: string | null;
}

export interface FiatRates {
  rates: FiatRate[];
  asOf: string;
  stale: boolean;
  source: "CoinGecko";
}

const SCALE = 100_000_000n;

/** A decimal rate from CoinGecko to 1e8 fixed point, or null if unusable. */
export function toFixed(v: unknown): bigint | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n) || n <= 0) return null;
  const fixed = BigInt(Math.round(n * 1e8));
  return fixed > 0n ? fixed : null;
}

/** Convert a sen (RM cents) amount into a currency's minor units. */
export function senToMinor(sen: bigint, myrPerUsdcFixed: bigint, perUsdcFixed: bigint): bigint | null {
  if (myrPerUsdcFixed <= 0n || perUsdcFixed <= 0n) return null;
  // sen -> USDC base (1e8 fixed) -> target currency -> minor units
  return (sen * perUsdcFixed) / myrPerUsdcFixed;
}

/** Live rates per 1 USDC for the cash-account currencies. */
export async function getFiatRates(): Promise<FiatRates> {
  const vs = FIAT_CURRENCIES.map((c) => c.code).join(",");
  const r = await cgFetch<Record<string, Record<string, number>>>(
    `/simple/price?ids=usd-coin&vs_currencies=${vs}`,
    { ttlMs: 60_000 },
  );
  const row = r.value["usd-coin"] ?? {};
  return {
    rates: FIAT_CURRENCIES.map((c) => ({
      code: c.code,
      label: c.label,
      name: c.name,
      symbol: c.symbol,
      perUsdc: toFixed(row[c.code])?.toString() ?? null,
    })),
    asOf: r.asOf.toISOString(),
    stale: r.stale,
    source: "CoinGecko",
  };
}

export { SCALE as FIAT_SCALE };
