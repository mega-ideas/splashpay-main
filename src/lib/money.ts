// Money is integers in the smallest unit: sen for ringgit, base units for
// tokens. Never floats. Prices from outside (CoinGecko) are converted once, at
// the boundary, into fixed-point bigints by `parseDecimal`.

export const SEN_PER_RINGGIT = 100n;

/** Rates are fixed point with 8 decimals: 4.14 MYR per USD -> 414_000_000n. */
export const RATE_DECIMALS = 8;
export const RATE_SCALE = 10n ** BigInt(RATE_DECIMALS);

export class MoneyError extends Error {}

function toBig(value: bigint | number): bigint {
  if (typeof value === "bigint") return value;
  if (!Number.isSafeInteger(value)) throw new MoneyError(`not a safe integer: ${value}`);
  return BigInt(value);
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Parse a decimal string ("4.1432", "1e-7" is rejected) into a bigint scaled
 * by 10^decimals. Rounds half up past `decimals`. Throws on anything that is
 * not a plain non-negative decimal.
 */
export function parseDecimal(input: string, decimals: number): bigint {
  const s = input.trim();
  if (!/^\d+(\.\d+)?$/.test(s)) throw new MoneyError(`not a decimal: "${input}"`);
  const [whole = "0", frac = ""] = s.split(".");
  const scale = 10n ** BigInt(decimals);
  const kept = frac.slice(0, decimals).padEnd(decimals, "0");
  let out = BigInt(whole) * scale + (decimals > 0 ? BigInt(kept) : 0n);
  const next = frac.charAt(decimals);
  if (next !== "" && Number(next) >= 5) out += 1n;
  return out;
}

/**
 * A JSON price (a JS number from an API) to fixed point. Uses the number's
 * shortest round-trip string, so 4.14 stays 4.14, never 4.1399999.
 */
export function priceToFixed(price: number, decimals = RATE_DECIMALS): bigint {
  if (!Number.isFinite(price) || price < 0) throw new MoneyError(`bad price: ${price}`);
  let s = String(price);
  if (/e/i.test(s)) s = price.toFixed(Math.min(decimals + 2, 20));
  return parseDecimal(s, decimals);
}

/** Format base units with `decimals` places, trimming to `maxFraction`. */
export function formatUnits(base: bigint | number, decimals: number, maxFraction = decimals): string {
  const v = toBig(base);
  const neg = v < 0n;
  const abs = neg ? -v : v;
  const scale = 10n ** BigInt(decimals);
  let whole = abs / scale;
  let frac = abs % scale;
  if (maxFraction < decimals) {
    const cut = 10n ** BigInt(decimals - maxFraction);
    const rem = frac % cut;
    frac = frac / cut;
    if (rem * 2n >= cut) frac += 1n;
    if (frac >= 10n ** BigInt(maxFraction)) {
      whole += 1n;
      frac = 0n;
    }
  }
  const places = Math.min(maxFraction, decimals);
  const fracStr = places > 0 ? frac.toString().padStart(places, "0") : "";
  return `${neg ? "-" : ""}${groupThousands(whole.toString())}${fracStr ? `.${fracStr}` : ""}`;
}

export interface RinggitParts {
  sign: "" | "-" | "+";
  whole: string;
  cents: string;
}

/**
 * Split a minor-unit amount into display parts, at any number of decimals:
 * 182670 at 2 -> { whole: "1,826", cents: "70" }, and 16000 at 0 ->
 * { whole: "16,000", cents: "" }.
 *
 * The decimals argument is what lets one Amount component show rupiah and
 * dong, which are written without any (Part 1, 16 Dec 2026).
 */
export function minorParts(value: bigint | number, decimals = 2, signed = false): RinggitParts {
  const v = toBig(value);
  const abs = v < 0n ? -v : v;
  const sign = v < 0n ? "-" : signed && v > 0n ? "+" : "";
  const scale = 10n ** BigInt(decimals);
  return {
    sign,
    whole: groupThousands((abs / scale).toString()),
    cents: decimals > 0 ? (abs % scale).toString().padStart(decimals, "0") : "",
  };
}

/** Split sen into display parts: 182670 -> { whole: "1,826", cents: "70" }. */
export function ringgitParts(sen: bigint | number, signed = false): RinggitParts {
  return minorParts(sen, 2, signed);
}

/** "RM 18.50", "-18.50" (bare), "+RM 50.00". */
export function formatRinggit(sen: bigint | number, opts: { bare?: boolean; signed?: boolean } = {}): string {
  const p = ringgitParts(sen, opts.signed);
  return `${p.sign}${opts.bare ? "" : "RM "}${p.whole}.${p.cents}`;
}

/** Parse what a person typed ("18.5", "1,200") into sen. */
export function parseRinggit(input: string): bigint {
  const cleaned = input.replace(/^RM\s*/i, "").replace(/,/g, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) throw new MoneyError(`not an amount: "${input}"`);
  return parseDecimal(cleaned, 2);
}

function ceilDiv(a: bigint, b: bigint): bigint {
  if (b <= 0n) throw new MoneyError("division by zero");
  return (a + b - 1n) / b;
}

/**
 * MYRC is a ringgit stablecoin with 6 decimals: RM 1 = 1_000_000 base units
 * at par. The café is owed exactly the bill in MYRC.
 */
export function senToMyrcBase(sen: bigint | number, myrcDecimals = 6): bigint {
  const v = toBig(sen);
  if (v < 0n) throw new MoneyError("negative amount");
  return v * 10n ** BigInt(myrcDecimals - 2);
}

/**
 * How many USD-stablecoin base units cover `sen` at `myrPerUsd` (fixed point,
 * RATE_DECIMALS). Rounds up so the café is never short.
 */
export function senToUsdBase(sen: bigint | number, myrPerUsd: bigint, usdDecimals = 6): bigint {
  const v = toBig(sen);
  if (v < 0n) throw new MoneyError("negative amount");
  if (myrPerUsd <= 0n) throw new MoneyError("bad rate");
  // usd = (sen / 100) / rate  ->  base = sen * 10^dec * SCALE / (100 * rate)
  return ceilDiv(v * 10n ** BigInt(usdDecimals) * RATE_SCALE, SEN_PER_RINGGIT * myrPerUsd);
}

/** USD-stablecoin base units to sen at `myrPerUsd`, rounded down. */
export function usdBaseToSen(base: bigint | number, myrPerUsd: bigint, usdDecimals = 6): bigint {
  const v = toBig(base);
  return (v * myrPerUsd * SEN_PER_RINGGIT) / (10n ** BigInt(usdDecimals) * RATE_SCALE);
}

/** Basis points of an amount, rounded down. */
export function bpsOf(amount: bigint, bps: number): bigint {
  if (!Number.isInteger(bps) || bps < 0 || bps > 10_000) throw new MoneyError(`bad bps: ${bps}`);
  return (amount * BigInt(bps)) / 10_000n;
}

/** |a - b| / b in basis points, for peg and price-agreement checks. */
export function deviationBps(a: bigint, b: bigint): number {
  if (b <= 0n) throw new MoneyError("bad reference");
  const diff = a > b ? a - b : b - a;
  return Number((diff * 10_000n) / b);
}

/** Format a fixed-point rate: 414000000n -> "4.14". */
export function formatRate(rate: bigint, maxFraction = 4): string {
  const [whole, frac = ""] = formatUnits(rate, RATE_DECIMALS, maxFraction).split(".");
  return `${whole}.${frac.replace(/0+$/, "").padEnd(2, "0")}`;
}
