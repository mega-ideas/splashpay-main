// Jupiter Perpetuals market data (D-perps, 14 Dec 2026). Display only:
// Splashz places no perpetual trades and has no Long or Short button. Every
// number here is read from the chain or from CoinGecko and shown; none of it
// ever builds a transaction.
//
// Jupiter has no public Perps HTTP API - their own docs say it "is still a
// work in progress" (developers.jup.ag/docs/perps, read 14 Dec 2026) and point
// at the on-chain accounts instead. So the on-chain side is read straight from
// the Perpetuals program's Custody accounts and decoded here. The off-chain
// side (price, 24h move) stays CoinGecko, the same source as the rest of the
// app, so the two never disagree about what a coin costs.

/** The Perpetuals program that owns every custody account below. */
export const PERPS_PROGRAM = "PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQJu";

/** Where "View on Jupiter Perps" goes. */
export const JUP_PERPS_URL = "https://jup.ag/perps";

/**
 * The three markets Jupiter Perps trades, with the JLP custody account that
 * holds each one's state. Addresses from developers.jup.ag/docs/perps/custody-account,
 * checked against mainnet on 14 Dec 2026: all three are owned by PERPS_PROGRAM
 * and decode to 2000-byte custody accounts. The pool's USDC, USDT and JupUSD
 * custodies are collateral, not markets, so they are not listed.
 */
export const PERP_MARKETS = [
  { symbol: "SOL", coinId: "solana", name: "Solana", custody: "7xS2gz2bTp3fwCC7knJvUWTEU9Tycczu6VhJYKgi1wdz" },
  { symbol: "ETH", coinId: "ethereum", name: "Ethereum", custody: "AQCGyheWPLeo6Qp9WpYS9m3Qj479t7R636N9ey1rEjEn" },
  { symbol: "BTC", coinId: "bitcoin", name: "Bitcoin", custody: "5Pv3gM9JrFFH883SWAhvJC9RPYmo8UNxuFtv5bMMALkm" },
] as const;

export type PerpSymbol = (typeof PERP_MARKETS)[number]["symbol"];

/* ------------------------------------------------------------------ scales */

/** USD figures in the custody account carry 6 decimals, like USDC. */
export const USD_SCALE = 1_000_000n;
/** `maxLeverage` is x10,000, so 5,000,000 is 500x. */
export const LEVERAGE_SCALE = 10_000n;
/** Utilisation is a fraction of 1e9 on-chain, so 800,000,000 is 80%. */
export const UTIL_SCALE = 1_000_000_000n;
/** Rates are basis points: 10,000 bps is 100% a year. */
export const BPS = 10_000n;
/** Hours in the year Jupiter divides the yearly rate by. */
export const HOURS_PER_YEAR = 8760n;

/* ----------------------------------------------------------------- decoding */

/**
 * Byte offsets inside a Custody account, worked out from the Perpetuals IDL
 * (the `custody` account, after its 8-byte Anchor discriminator) and checked
 * against the three live accounts on 14 Dec 2026 - SOL decoded to 9 decimals
 * and 4.79m tokens owned, BTC to 8 decimals and 1,483 owned, both of which
 * match the JLP pool.
 *
 * Only the fields this screen shows are read. Anything after `jumpRateState`
 * is left alone: `priceImpactBuffer` ends the struct with a 60-long array and
 * an f32, and nothing here needs it.
 */
const OFF = {
  decimals: 104,
  isStable: 105,
  maxLeverage: 175,
  maxGlobalLongSizes: 183,
  maxGlobalShortSizes: 191,
  owned: 222,
  locked: 230,
  guaranteedUsd: 238,
  globalShortSizes: 246,
  globalShortAveragePrices: 254,
  lastUpdate: 278,
  jumpMinRateBps: 352,
  jumpMaxRateBps: 360,
  jumpTargetRateBps: 368,
  jumpTargetUtilization: 376,
} as const;

/** The last byte any offset above reads. A shorter account is not a custody. */
export const MIN_CUSTODY_BYTES = OFF.jumpTargetUtilization + 8;

export interface Custody {
  /** Decimals of the custody's own token, for `owned` and `locked`. */
  decimals: number;
  /** Tokens the pool holds for this custody, in base units. */
  owned: bigint;
  /** Tokens locked to pay out open positions, in base units. */
  locked: bigint;
  /** Total USD borrowed across every long (size - collateral), 1e6. */
  guaranteedUsd: bigint;
  /** Total USD position size across every short, 1e6. */
  globalShortSizes: bigint;
  /** Average entry price of open shorts, 1e6. */
  globalShortAveragePrices: bigint;
  /** The pool's cap on total long size, USD 1e6. */
  maxGlobalLongSizes: bigint;
  /** The pool's cap on total short size, USD 1e6. */
  maxGlobalShortSizes: bigint;
  /** Maximum leverage, x10,000. */
  maxLeverage: bigint;
  /** When the borrow-fee state was last updated, UNIX seconds. */
  lastUpdate: bigint;
  jump: JumpRate;
}

/** The pool's borrow-rate curve: slow to the target, then steep. */
export interface JumpRate {
  minRateBps: bigint;
  targetRateBps: bigint;
  maxRateBps: bigint;
  /** Utilisation where the curve turns, out of 1e9. */
  targetUtilization: bigint;
}

const u64 = (b: Uint8Array, o: number): bigint => {
  let v = 0n;
  for (let i = 7; i >= 0; i--) v = (v << 8n) | BigInt(b[o + i]!);
  return v;
};

const i64 = (b: Uint8Array, o: number): bigint => {
  const v = u64(b, o);
  return v >= 1n << 63n ? v - (1n << 64n) : v;
};

/** Decode the fields this screen uses out of a raw Custody account. */
export function decodeCustody(bytes: Uint8Array): Custody {
  if (bytes.length < MIN_CUSTODY_BYTES) {
    throw new Error(`custody account too short: ${bytes.length} bytes`);
  }
  return {
    decimals: bytes[OFF.decimals]!,
    owned: u64(bytes, OFF.owned),
    locked: u64(bytes, OFF.locked),
    guaranteedUsd: u64(bytes, OFF.guaranteedUsd),
    globalShortSizes: u64(bytes, OFF.globalShortSizes),
    globalShortAveragePrices: u64(bytes, OFF.globalShortAveragePrices),
    maxGlobalLongSizes: u64(bytes, OFF.maxGlobalLongSizes),
    maxGlobalShortSizes: u64(bytes, OFF.maxGlobalShortSizes),
    maxLeverage: u64(bytes, OFF.maxLeverage),
    lastUpdate: i64(bytes, OFF.lastUpdate),
    jump: {
      minRateBps: u64(bytes, OFF.jumpMinRateBps),
      targetRateBps: u64(bytes, OFF.jumpTargetRateBps),
      maxRateBps: u64(bytes, OFF.jumpMaxRateBps),
      targetUtilization: u64(bytes, OFF.jumpTargetUtilization),
    },
  };
}

/* -------------------------------------------------------------------- rates */

/**
 * How much of the pool's tokens are working, out of 1e9.
 *
 * Jupiter's formula is `locked / owned`, and 0 when either side is 0. JLP
 * Loans adds the lent USDC to both sides, which only moves the USDC custody -
 * and USDC is collateral here, not one of the three markets - so there is
 * nothing to add on SOL, ETH or BTC.
 */
export function utilization(owned: bigint, locked: bigint): bigint {
  if (owned <= 0n || locked <= 0n) return 0n;
  const u = (locked * UTIL_SCALE) / owned;
  return u > UTIL_SCALE ? UTIL_SCALE : u;
}

/**
 * The yearly borrow rate in basis points at this utilisation, straight off the
 * pool's own curve (docs.jup.ag/user-docs/trade/perps/fees, read 14 Dec 2026):
 * a line from the minimum up to the target rate at the target utilisation,
 * then a steeper line up to the maximum at full utilisation.
 */
export function yearlyRateBps(util: bigint, jump: JumpRate): bigint {
  const { minRateBps, targetRateBps, maxRateBps, targetUtilization } = jump;
  if (util <= targetUtilization) {
    if (targetUtilization <= 0n) return minRateBps;
    return minRateBps + ((targetRateBps - minRateBps) * util) / targetUtilization;
  }
  const headroom = UTIL_SCALE - targetUtilization;
  if (headroom <= 0n) return targetRateBps;
  return targetRateBps + ((maxRateBps - targetRateBps) * (util - targetUtilization)) / headroom;
}

/**
 * The hourly borrow rate, as a percentage scaled by 1e8.
 *
 * Jupiter charges the fee hourly on the whole position: `size x hourly rate x
 * hours open`. The hourly rate is the yearly rate divided by 8,760. Scaling by
 * 1e8 keeps four decimal places of a percent in an integer, which is what the
 * screen shows, so no float ever touches it.
 */
export function hourlyRatePct1e8(yearlyBps: bigint): bigint {
  return (yearlyBps * 1_000_000n) / HOURS_PER_YEAR;
}

/** "0.0014%" from `hourlyRatePct1e8`, always four decimals. */
export function formatHourlyRate(pct1e8: bigint): string {
  const whole = pct1e8 / 100_000_000n;
  const frac = (pct1e8 % 100_000_000n) / 10_000n;
  return `${whole}.${frac.toString().padStart(4, "0")}%`;
}

/** "12.6%" from a yearly figure in basis points, one decimal. */
export function formatYearlyRate(bps: bigint): string {
  const tenths = bps / 10n;
  return `${tenths / 10n}.${tenths % 10n}%`;
}

/* ---------------------------------------------------------- open interest */

/**
 * What share of a side's cap is in use, in basis points of the cap.
 *
 * The pool refuses new positions on a side once its cap is full, so this is
 * the number that says whether a market still has room.
 */
export function capUsedBps(sizeUsd: bigint, capUsd: bigint): bigint {
  if (capUsd <= 0n) return 0n;
  const used = (sizeUsd * BPS) / capUsd;
  return used > BPS ? BPS : used;
}

/**
 * Longs' share of total open interest, in basis points.
 *
 * Longs and shorts are each a contract against the pool rather than against
 * each other, so the two sides are added, not netted. 5,000 means the two
 * sides are even.
 */
export function longShareBps(longUsd: bigint, shortUsd: bigint): bigint {
  const total = longUsd + shortUsd;
  if (total <= 0n) return 5_000n;
  return (longUsd * BPS) / total;
}

/* ------------------------------------------------------------------ shapes */

/** One market, as the API hands it to the screen. */
export interface PerpMarket {
  symbol: string;
  name: string;
  coinId: string;
  custody: string;
  /** CoinGecko price in the asked currency, or null when it is unavailable. */
  price: number | null;
  change24h: number | null;
  image: string | null;
  /** Long open interest in US$ (whole dollars). */
  longUsd: number;
  /** Short open interest in US$ (whole dollars). */
  shortUsd: number;
  longCapUsd: number;
  shortCapUsd: number;
  /** Longs' share of the two sides, 0-10,000. */
  longShareBps: number;
  /** Pool utilisation, 0-10,000. */
  utilizationBps: number;
  /** Yearly borrow rate in basis points. */
  yearlyRateBps: number;
  /** Hourly borrow rate as a percent x 1e8. */
  hourlyRatePct1e8: number;
  /** Maximum leverage, whole x. */
  maxLeverageX: number;
  /** Average entry price of open shorts, US$. */
  shortAvgPriceUsd: number;
  /** When the pool last updated this custody's borrow state, ISO. */
  updatedAt: string | null;
}

export interface PerpsResponse {
  markets: PerpMarket[];
  /** Currency the prices are in. */
  vs: string;
  /** When the on-chain read happened, ISO. */
  asOf: string;
  /** True when the chain read failed and this is the last good answer. */
  stale: boolean;
}

/** Turn a decoded custody into the numbers the screen shows. */
export function marketFrom(
  m: { symbol: string; name: string; coinId: string; custody: string },
  c: Custody,
): Omit<PerpMarket, "price" | "change24h" | "image"> {
  const util = utilization(c.owned, c.locked);
  const yearly = yearlyRateBps(util, c.jump);
  const usd = (v: bigint) => Number(v / USD_SCALE);
  return {
    symbol: m.symbol,
    name: m.name,
    coinId: m.coinId,
    custody: m.custody,
    longUsd: usd(c.guaranteedUsd),
    shortUsd: usd(c.globalShortSizes),
    longCapUsd: usd(c.maxGlobalLongSizes),
    shortCapUsd: usd(c.maxGlobalShortSizes),
    longShareBps: Number(longShareBps(c.guaranteedUsd, c.globalShortSizes)),
    utilizationBps: Number((util * BPS) / UTIL_SCALE),
    yearlyRateBps: Number(yearly),
    hourlyRatePct1e8: Number(hourlyRatePct1e8(yearly)),
    maxLeverageX: Number(c.maxLeverage / LEVERAGE_SCALE),
    shortAvgPriceUsd: usd(c.globalShortAveragePrices),
    updatedAt: c.lastUpdate > 0n ? new Date(Number(c.lastUpdate) * 1000).toISOString() : null,
  };
}

/** "$17.7m", "$842k", "$520" - open interest, read at a glance. */
export function formatUsdShort(usd: number): string {
  if (!Number.isFinite(usd) || usd < 0) return "—";
  if (usd >= 1_000_000_000) return `$${(usd / 1_000_000_000).toFixed(1)}b`;
  if (usd >= 1_000_000) return `$${(usd / 1_000_000).toFixed(1)}m`;
  if (usd >= 1_000) return `$${Math.round(usd / 1_000)}k`;
  return `$${Math.round(usd)}`;
}

/**
 * "$50,166" - a whole-dollar price with thousands separators.
 *
 * The shorts' average entry sits in a narrow column beside two other figures,
 * and the app's full price format ("US$50,166.43") ran past its edge. Cents on
 * an average entry price tell nobody anything, so they go.
 */
export function formatUsdWhole(usd: number): string {
  if (!Number.isFinite(usd) || usd < 0) return "—";
  const digits = Math.round(usd).toString();
  let out = "";
  for (let i = 0; i < digits.length; i++) {
    const fromEnd = digits.length - i;
    if (i > 0 && fromEnd % 3 === 0) out += ",";
    out += digits[i];
  }
  return `$${out}`;
}

/** "8.3%" from basis points, one decimal. */
export function formatBpsPct(bps: number): string {
  return `${(bps / 100).toFixed(1)}%`;
}
