// Explore vaults (spec 3, 5.5): a short, fixed list of Solana stablecoin
// vaults. Only Jupiter Lend USDC can be used in Splash today; every other row
// is information only, with rates from DeFiLlama, and says "Coming soon" for
// depositing. Rates are never made up: if DeFiLlama has no number, the row
// says "unavailable".
//
// Pure module: shared by the server (src/server/yields.ts), the screens and
// the unit tests.

import { mean30dBps } from "@/lib/earn";

export type VaultRisk = "lower" | "medium" | "higher";

export interface VaultInfo {
  /** URL slug: /grow/<slug>. Never "explore", "earn" or "funds". */
  slug: string;
  name: string;
  protocol: string;
  /** What you put in. */
  asset: "USDC" | "USDT" | "USDY";
  risk: VaultRisk;
  /** One line under the name. */
  blurb: string;
  /** Where the yield comes from (detail screen). */
  source: string;
  kind: string;
  withdraw: string;
  /** DeFiLlama pool id (yields.llama.fi/chart/<pool>). */
  pool: string;
  /** True only for the vault Splash can deposit into today. */
  actionable: boolean;
}

/** Jupiter Lend USDC: the one real Earn vault (src/server/lend.ts). */
export const JUPITER_LEND_USDC = "jupiter-lend-usdc";

/** Pool ids checked against yields.llama.fi on 5 Dec 2026. */
export const VAULTS: readonly VaultInfo[] = [
  {
    slug: JUPITER_LEND_USDC,
    name: "Jupiter Lend USDC",
    protocol: "Jupiter Lend",
    asset: "USDC",
    risk: "lower",
    blurb: "Lending · withdraw any time",
    source: "People borrow USDC on Jupiter Lend and pay interest. You get that interest. The rate moves with demand.",
    kind: "Lending",
    withdraw: "Any time",
    pool: "d783c8df-e2ed-44b4-8317-161ccc1b5f06",
    actionable: true,
  },
  {
    slug: "jupiter-lend-usdt",
    name: "Jupiter Lend USDT",
    protocol: "Jupiter Lend",
    asset: "USDT",
    risk: "lower",
    blurb: "Lending · withdraw any time",
    source: "People borrow USDT on Jupiter Lend and pay interest. The rate moves with demand.",
    kind: "Lending",
    withdraw: "Any time",
    pool: "a2fbc7ec-22c2-43fe-aa42-49f854aa940d",
    actionable: false,
  },
  {
    slug: "kamino-steakhouse-usdc",
    name: "Kamino Steakhouse USDC",
    protocol: "Kamino",
    asset: "USDC",
    risk: "lower",
    blurb: "Curated lending vault",
    source: "A curator spreads USDC across Kamino lending markets. Borrowers pay the interest.",
    kind: "Curated lending",
    withdraw: "Usually any time",
    pool: "058afa77-d1cc-537c-9c28-1da002b45631",
    actionable: false,
  },
  {
    slug: "ondo-usdy",
    name: "Ondo USDY",
    protocol: "Ondo",
    asset: "USDY",
    risk: "medium",
    blurb: "US Treasury bills · non-US only",
    source: "A token backed by short-term US Treasuries and bank deposits. Only for people outside the US.",
    kind: "Tokenised Treasuries",
    withdraw: "Sell or redeem",
    pool: "00b83068-9f87-4411-b5d7-5d2ff48c40c4",
    actionable: false,
  },
  {
    slug: "kamino-maple-usdc",
    name: "Kamino Maple Market USDC",
    protocol: "Kamino",
    asset: "USDC",
    risk: "medium",
    blurb: "Lending against Maple syrupUSDC",
    source: "You lend USDC in a Kamino market where borrowers post Maple's syrupUSDC as collateral.",
    kind: "Lending",
    withdraw: "When the market has cash",
    pool: "7e004195-6b2c-4c6e-b985-f3d64ca1469d",
    actionable: false,
  },
  {
    slug: "kamino-rwa-usdc",
    name: "Kamino RWA USDC",
    protocol: "Kamino",
    asset: "USDC",
    risk: "higher",
    blurb: "Private credit",
    source: "USDC is lent against real-world loans (private credit). Higher yield, harder to exit and value.",
    kind: "Private credit",
    withdraw: "When the market has cash",
    pool: "8c4bbc10-5763-5d5b-8450-05ddd24b1c33",
    actionable: false,
  },
];

export const RISK_ORDER: readonly VaultRisk[] = ["lower", "medium", "higher"];

export const RISK_LABEL: Record<VaultRisk, string> = {
  lower: "Lower risk",
  medium: "Medium risk",
  higher: "Higher risk",
};

/**
 * The Earn risk lines (spec 5.5). Every Earn screen shows these and the
 * "Interest-based, not Shariah" label.
 */
export const EARN_RISK =
  "Interest-based, not Shariah. The rate changes and isn't guaranteed. Smart-contract protocols can fail and you could lose money. Splash never holds your money.";

export const EARN_RISK_POINTS = [
  "Smart-contract risk: you can lose money",
  "The rate can drop at any time",
  "Interest-based (conventional), not Shariah",
] as const;

export function vaultBySlug(slug: string): VaultInfo | null {
  return VAULTS.find((v) => v.slug === slug) ?? null;
}

/** A DeFiLlama chart point (yields.llama.fi/chart/<pool>). */
export interface LlamaPoint {
  timestamp: string;
  apy: number | null;
  tvlUsd?: number | null;
}

/** Display-only market data for one vault. Rates in basis points a year. */
export interface VaultYield {
  /** Latest APY DeFiLlama reported. */
  apyBps: number | null;
  /** Mean of the last 30 days. */
  apy30dBps: number | null;
  /** Value locked, whole US dollars (display only). */
  tvlUsd: number | null;
  /** Time of DeFiLlama's latest point. */
  asOf: string | null;
}

export const NO_YIELD: VaultYield = { apyBps: null, apy30dBps: null, tvlUsd: null, asOf: null };

/** Percent (4.47) to basis points (447). Null for anything that isn't a sane rate. */
export function pctToBps(pct: unknown): number | null {
  if (typeof pct !== "number" || !Number.isFinite(pct) || pct < 0 || pct > 1000) return null;
  return Math.round(pct * 100);
}

/** Latest rate, 30-day mean and TVL from a DeFiLlama chart series. */
export function summariseChart(points: LlamaPoint[], now = Date.now()): VaultYield {
  const valid = points.filter((p) => typeof p.timestamp === "string" && Number.isFinite(Date.parse(p.timestamp)));
  if (valid.length === 0) return NO_YIELD;
  const latest = valid.reduce((a, b) => (Date.parse(b.timestamp) > Date.parse(a.timestamp) ? b : a));
  // A series whose newest point is over a week old is dead: say unavailable.
  if (now - Date.parse(latest.timestamp) > 7 * 86_400_000) return NO_YIELD;
  const tvl = typeof latest.tvlUsd === "number" && Number.isFinite(latest.tvlUsd) && latest.tvlUsd >= 0 ? Math.round(latest.tvlUsd) : null;
  return {
    apyBps: pctToBps(latest.apy),
    apy30dBps: mean30dBps(valid, now),
    tvlUsd: tvl,
    asOf: new Date(Date.parse(latest.timestamp)).toISOString(),
  };
}

/** One row of /api/yields. */
export type VaultRow = VaultInfo & VaultYield;

export interface YieldsResponse {
  vaults: VaultRow[];
  /** False when DeFiLlama answered for none of the vaults. */
  available: boolean;
  /** True when some numbers are an older, last-good copy. */
  stale: boolean;
  source: "DeFiLlama";
  asOf: string;
}

export type VaultFilter = "all" | "USDC" | "USDT" | "lower";

export function filterVaults<T extends Pick<VaultInfo, "asset" | "risk">>(rows: readonly T[], filter: VaultFilter, showHigher: boolean): T[] {
  return rows.filter((r) => {
    if (!showHigher && r.risk === "higher") return false;
    if (filter === "USDC" || filter === "USDT") return r.asset === filter;
    if (filter === "lower") return r.risk === "lower";
    return true;
  });
}

/** Group rows by risk, in risk order, dropping empty groups. */
export function groupByRisk<T extends Pick<VaultInfo, "risk">>(rows: readonly T[]): Array<{ risk: VaultRisk; rows: T[] }> {
  return RISK_ORDER.map((risk) => ({ risk, rows: rows.filter((r) => r.risk === risk) })).filter((g) => g.rows.length > 0);
}

/** "4.47%" or "unavailable". Never a made-up number. */
export function rateText(bps: number | null | undefined): string {
  return typeof bps === "number" && Number.isFinite(bps) ? `${(bps / 100).toFixed(2)}%` : "unavailable";
}

/** Compact US dollars for display: 445455157 -> "US$ 445.5M". */
export function compactUsd(usd: number | bigint | null | undefined): string {
  if (usd === null || usd === undefined) return "unavailable";
  const n = typeof usd === "bigint" ? usd : BigInt(Math.round(usd));
  if (n < 0n) return "unavailable";
  const units: Array<[bigint, string]> = [
    [1_000_000_000n, "B"],
    [1_000_000n, "M"],
    [1_000n, "K"],
  ];
  for (const [size, suffix] of units) {
    if (n >= size) {
      // One decimal, rounded half up, in integers.
      const tenths = (n * 10n + size / 2n) / size;
      const whole = tenths / 10n;
      const frac = tenths % 10n;
      return `US$ ${whole}${frac === 0n ? "" : `.${frac}`}${suffix}`;
    }
  }
  return `US$ ${n}`;
}

/** Estimated earnings a day at today's rate, in base units (integer math). */
export function dailyEarnBase(positionBase: bigint, rateBps: number): bigint {
  if (positionBase <= 0n || !Number.isFinite(rateBps) || rateBps <= 0) return 0n;
  return (positionBase * BigInt(Math.round(rateBps))) / 10_000n / 365n;
}
