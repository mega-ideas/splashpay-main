/**
 * What money is *shown* in (Part 1, 16 Dec 2026).
 *
 * Splashz's ledger is sen - hundredths of a ringgit, as integers, everywhere
 * money is counted. That does not change here and must not: a display
 * currency is a lens over the same stored number, never a second copy of it.
 * Everything below converts sen into a currency's minor units for the screen
 * and nothing in this file is ever written to the database.
 *
 * The app shipped with an MYR/USD toggle on Home and Assets, which told every
 * user the product was Malaysian. It is Malaysian, but the wallet isn't: the
 * money is USDC in the user's own wallet, and a cafe in Penang and a customer
 * in Manila are looking at the same balance. So the toggle became a setting
 * with twelve currencies, defaulted from the browser's own locale.
 */

export const DISPLAY_CURRENCIES = [
  "USD",
  "MYR",
  "SGD",
  "IDR",
  "PHP",
  "THB",
  "VND",
  "EUR",
  "GBP",
  "AUD",
  "CAD",
  "NGN",
] as const;

export type DisplayCurrency = (typeof DISPLAY_CURRENCIES)[number];

export const DEFAULT_DISPLAY_CURRENCY: DisplayCurrency = "USD";

/** CoinGecko's `vs_currencies` code for each. Lower case is what it wants. */
export const CG_VS: Record<DisplayCurrency, string> = {
  USD: "usd",
  MYR: "myr",
  SGD: "sgd",
  IDR: "idr",
  PHP: "php",
  THB: "thb",
  VND: "vnd",
  EUR: "eur",
  GBP: "gbp",
  AUD: "aud",
  CAD: "cad",
  NGN: "ngn",
};

/**
 * What goes in front of the number. `Amount` renders these verbatim, so they
 * are the short forms people actually read on a till receipt, not ISO codes.
 */
export const CURRENCY_SYMBOL: Record<DisplayCurrency, string> = {
  USD: "US$",
  MYR: "RM",
  SGD: "S$",
  IDR: "Rp",
  PHP: "₱",
  THB: "฿",
  VND: "₫",
  EUR: "€",
  GBP: "£",
  AUD: "A$",
  CAD: "C$",
  NGN: "₦",
};

export const CURRENCY_NAME: Record<DisplayCurrency, string> = {
  USD: "US dollar",
  MYR: "Malaysian ringgit",
  SGD: "Singapore dollar",
  IDR: "Indonesian rupiah",
  PHP: "Philippine peso",
  THB: "Thai baht",
  VND: "Vietnamese dong",
  EUR: "Euro",
  GBP: "British pound",
  AUD: "Australian dollar",
  CAD: "Canadian dollar",
  NGN: "Nigerian naira",
};

/**
 * How many decimal places the screen shows.
 *
 * Rupiah and dong are written without them: a coffee is Rp 25.000, and
 * "Rp 25.000,00" is how you tell a reader the app was built somewhere else.
 * ISO 4217 gives rupiah two minor units, and this is deliberately not that -
 * it is a display rule, and no amount here is ever stored.
 */
export const CURRENCY_DECIMALS: Record<DisplayCurrency, number> = {
  USD: 2,
  MYR: 2,
  SGD: 2,
  IDR: 0,
  PHP: 2,
  THB: 2,
  VND: 0,
  EUR: 2,
  GBP: 2,
  AUD: 2,
  CAD: 2,
  NGN: 2,
};

export const isDisplayCurrency = (v: unknown): v is DisplayCurrency =>
  typeof v === "string" && (DISPLAY_CURRENCIES as readonly string[]).includes(v);

/** Cookie the server reads so the first paint is already in the right money. */
export const CURRENCY_COOKIE = "splashz-currency";
/** localStorage key, read before the prefs round-trip lands. */
export const CURRENCY_KEY = "splashz-currency";

/**
 * Which currency a region spends. Only the twelve above appear; everywhere
 * else falls back to US dollars, which is also what the wallet actually
 * holds.
 */
const REGION: Record<string, DisplayCurrency> = {
  MY: "MYR",
  SG: "SGD",
  ID: "IDR",
  PH: "PHP",
  TH: "THB",
  VN: "VND",
  GB: "GBP",
  AU: "AUD",
  CA: "CAD",
  NG: "NGN",
  US: "USD",
  // The euro area. Listed rather than inferred: membership is a fact about
  // these countries, not something to guess from a language tag.
  AT: "EUR",
  BE: "EUR",
  HR: "EUR",
  CY: "EUR",
  EE: "EUR",
  FI: "EUR",
  FR: "EUR",
  DE: "EUR",
  GR: "EUR",
  IE: "EUR",
  IT: "EUR",
  LV: "EUR",
  LT: "EUR",
  LU: "EUR",
  MT: "EUR",
  NL: "EUR",
  PT: "EUR",
  SK: "EUR",
  SI: "EUR",
  ES: "EUR",
};

/**
 * The currency to start someone in, from a BCP 47 tag like "en-MY". Reads the
 * region, not the language: "en-MY" is ringgit and "ms-SG" is Singapore
 * dollars, because where you are decides what you pay in.
 */
export function currencyForLocale(tag: string | null | undefined): DisplayCurrency {
  if (!tag) return DEFAULT_DISPLAY_CURRENCY;
  const parts = tag.split("-");
  for (const part of parts.slice(1)) {
    const region = part.toUpperCase();
    if (region.length === 2 && REGION[region]) return REGION[region];
  }
  return DEFAULT_DISPLAY_CURRENCY;
}

/** Read the browser's preferred region. Safe to call during render. */
export function currencyFromBrowser(): DisplayCurrency {
  if (typeof navigator === "undefined") return DEFAULT_DISPLAY_CURRENCY;
  const tags = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of tags) {
    const c = currencyForLocale(tag);
    if (c !== DEFAULT_DISPLAY_CURRENCY) return c;
  }
  return DEFAULT_DISPLAY_CURRENCY;
}

/** Rates are units of a currency per 1 USDC, as 1e8 fixed point. */
export const FX_SCALE = 100_000_000n;

export class CurrencyError extends Error {}

/**
 * Convert sen into a display currency's minor units.
 *
 * `myrPerUsdc` and `perUsdc` are both "units per 1 USDC" at 1e8, so USDC is
 * the pivot and the scale cancels: sen -> USDC -> target. The multiply
 * happens before every divide, so the only rounding is the final one, and it
 * truncates - a balance never rounds up into money the wallet does not hold.
 */
export function senToDisplayMinor(
  sen: bigint,
  myrPerUsdc: bigint,
  perUsdc: bigint,
  currency: DisplayCurrency,
): bigint {
  if (myrPerUsdc <= 0n || perUsdc <= 0n) throw new CurrencyError("No usable rate.");
  const decimals = CURRENCY_DECIMALS[currency];
  // sen is already 2 decimals of MYR, so shift by (decimals - 2).
  const num = sen * perUsdc * 10n ** BigInt(Math.max(0, decimals - 2));
  const den = myrPerUsdc * 10n ** BigInt(Math.max(0, 2 - decimals));
  const neg = num < 0n;
  const q = (neg ? -num : num) / den;
  return neg ? -q : q;
}

/** Group a minor-unit amount for reading: "1234567" -> "12,345.67" at 2dp. */
export function formatDisplayMinor(minor: bigint, currency: DisplayCurrency): string {
  const decimals = CURRENCY_DECIMALS[currency];
  const neg = minor < 0n;
  const abs = neg ? -minor : minor;
  const scale = 10n ** BigInt(decimals);
  const whole = (abs / scale).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const frac = decimals > 0 ? `.${(abs % scale).toString().padStart(decimals, "0")}` : "";
  return `${neg ? "-" : ""}${whole}${frac}`;
}

/** The whole thing, symbol and all: "US$ 12,345.67". */
export function formatDisplay(minor: bigint, currency: DisplayCurrency): string {
  return `${CURRENCY_SYMBOL[currency]} ${formatDisplayMinor(minor, currency)}`;
}
