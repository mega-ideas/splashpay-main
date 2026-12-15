// Earn vaults (spec 3, 5.5). Since round 1 (11 Dec 2026) the list is only
// what Splashz can do: Jupiter Lend USDC. Compare-only vaults from other
// protocols were cut: Explore lists Earn on USDC and Stake SOL (JupSOL), both
// live. Rates are never made up: if a source has no number, the screen says
// "unavailable".
//
// Pure module: shared by the server (src/server/yields.ts), the screens and
// the unit tests.

import { mean30dBps } from "@/lib/earn";
import { FUND_POOLS } from "@/lib/funds";
import { STAKE_LLAMA_POOL } from "@/lib/stake";
import { formatRinggit } from "@/lib/money";

export type VaultRisk = "lower" | "medium" | "higher";

export interface VaultInfo {
  /** URL slug: /grow/<slug>. Never "explore", "earn", "funds" or "how". */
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
];

/* ---------------------------------------------------------------------------
   Earn more (13 Dec 2026): the same asset, priced at every place Solana pays
   a rate on it, so nobody has to leave Splashz to find out they could be
   earning more. Splashz moves the money only where it already has a signed
   flow; everywhere else the row is a link out, said plainly, the way the rest
   of the app says what it cannot do.

   What is deliberately NOT here, and why. The headline 7-9% USDC numbers on
   rate-comparison sites are curated RWA and credit vaults (RockawayX RWA
   USDC, Steakhouse USDC, Kamino Institutional Commodity Yield and the like):
   a manager lending against real-world collateral, not a lending-market rate.
   Putting one in this list beside Jupiter Lend would imply they are the same
   kind of thing at different prices. They are not, and a row cannot carry the
   explanation. The same goes for liquidity-pool APYs, where most of the
   number is trading fees carrying impermanent loss. Every venue below is
   like-for-like with the one above it: plain lending against crypto
   collateral, or liquid staking.

   Pool ids and rates read from yields.llama.fi on 13 Dec 2026.
--------------------------------------------------------------------------- */

export type VenueKind = "Lending" | "Liquid staking";

export interface Venue {
  id: string;
  protocol: string;
  /** What the protocol calls this market, or the token it issues. */
  market: string;
  asset: "USDC" | "SOL";
  kind: VenueKind;
  risk: VaultRisk;
  /** DeFiLlama pool id (yields.llama.fi/chart/<pool>). */
  pool: string;
  /** The Splashz screen that moves money here, when one exists. */
  move: string | null;
  /** The protocol's own site, for the places Splashz cannot move money to. */
  url: string;
}

export const VENUES: readonly Venue[] = [
  // --- USDC, plain lending ---
  {
    id: "jupiter-lend-usdc",
    protocol: "Jupiter Lend",
    market: "Earn",
    asset: "USDC",
    kind: "Lending",
    risk: "lower",
    pool: "d783c8df-e2ed-44b4-8317-161ccc1b5f06",
    move: `/grow/${JUPITER_LEND_USDC}`,
    url: "https://jup.ag/lend",
  },
  {
    id: "save-usdc",
    protocol: "Save",
    market: "Main Pool",
    asset: "USDC",
    kind: "Lending",
    risk: "medium",
    pool: "dde4c16c-504d-470b-9404-006287ce0906",
    move: null,
    url: "https://save.finance",
  },
  {
    // JLP as collateral: a smaller market than the two above, so its rate
    // swings further and a withdrawal can wait on borrowers repaying.
    id: "kamino-jlp-usdc",
    protocol: "Kamino Lend",
    market: "JLP Market",
    asset: "USDC",
    kind: "Lending",
    risk: "higher",
    pool: "62649c90-e61a-4ffc-ba31-3d754b7461fc",
    move: null,
    url: "https://app.kamino.finance",
  },
  // --- SOL, liquid staking ---
  {
    id: "jupsol",
    protocol: "Jupiter",
    market: "JupSOL",
    asset: "SOL",
    kind: "Liquid staking",
    risk: "lower",
    pool: STAKE_LLAMA_POOL,
    move: "/grow/stake",
    url: "https://jup.ag/jupsol",
  },
  {
    id: "inf",
    protocol: "Sanctum",
    market: "INF",
    asset: "SOL",
    kind: "Liquid staking",
    risk: "medium",
    pool: "3075a746-bdd1-4aac-bcd5-b035abee2622",
    move: null,
    url: "https://sanctum.so",
  },
  {
    id: "msol",
    protocol: "Marinade",
    market: "mSOL",
    asset: "SOL",
    kind: "Liquid staking",
    risk: "medium",
    pool: "b3f93865-5ec8-4662-90a0-11808e0aa2bd",
    move: null,
    url: "https://marinade.finance",
  },
  {
    id: "jitosol",
    protocol: "Jito",
    market: "JitoSOL",
    asset: "SOL",
    kind: "Liquid staking",
    risk: "medium",
    pool: "0e7d0722-9054-4907-8593-567b353c0900",
    move: null,
    url: "https://jito.network",
  },
];

/** Every pool the Earn screens price, each exactly once. */
export const PRICED_POOLS: readonly string[] = [...new Set([...VAULTS.map((v) => v.pool), ...VENUES.map((v) => v.pool), ...FUND_POOLS])];

export const VENUE_ASSETS: ReadonlyArray<Venue["asset"]> = ["USDC", "SOL"];

/**
 * The venues for one asset, best 30-day average first, with the rate attached.
 * A venue DeFiLlama has no number for keeps its place at the bottom rather
 * than disappearing: a missing rate is not a zero, and dropping the row would
 * quietly shorten the comparison.
 */
export function rankVenues<T extends { apy30dBps: number | null; apyBps: number | null }>(
  asset: Venue["asset"],
  rate: (pool: string) => T,
): Array<Venue & T> {
  return VENUES.filter((v) => v.asset === asset)
    .map((v) => ({ ...v, ...rate(v.pool) }))
    .sort((a, b) => {
      const x = a.apy30dBps ?? a.apyBps;
      const y = b.apy30dBps ?? b.apyBps;
      if (x === null && y === null) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      return y - x;
    });
}

/**
 * How much more a year the best venue pays than the one Splashz moves money
 * to, in basis points; null when either rate is missing or Splashz's own is
 * already the best. Never a promise: the caller states it as today's gap at a
 * variable rate, never as money the user will get.
 */
export function upliftBps(ranked: ReadonlyArray<{ move: string | null; apy30dBps: number | null; apyBps: number | null }>): number | null {
  const rate = (r: { apy30dBps: number | null; apyBps: number | null }) => r.apy30dBps ?? r.apyBps;
  const best = ranked.find((r) => rate(r) !== null);
  const ours = ranked.find((r) => r.move !== null && rate(r) !== null);
  if (!best || !ours || best === ours) return null;
  const gap = rate(best)! - rate(ours)!;
  return gap > 0 ? gap : null;
}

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
/** The Shariah label for Earn, exactly (D54). */
export const EARN_SHARIAH_LABEL = "Interest-based, not Shariah-compliant in our assessment";

export const EARN_RISK =
  "Interest-based, not Shariah-compliant in our assessment. The rate is variable and isn't guaranteed. Smart-contract protocols can fail and you could lose money. Splashz never holds your money.";

export const EARN_RISK_POINTS = [
  "Smart-contract risk: you can lose money",
  "The rate can drop at any time",
  "Interest-based (conventional), not Shariah-compliant in our assessment",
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
  /**
   * Every priced pool, by DeFiLlama pool id - the vaults above plus the
   * comparison venues, which have no Splashz screen to hang a row on. A pool
   * DeFiLlama has never answered for is present with null rates, so the UI
   * can tell "we asked and there is no number" from "we never asked".
   */
  rates: Record<string, VaultYield>;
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

// ---------------------------------------------------------------------------
// Grow copy and display helpers shared by every Earn screen.

/** One rate, one meaning: the 30-day average is the big number, today's rate sits small under it. */
export function rateDisplay(avg30dBps: number | null | undefined, todayBps: number | null | undefined): { big: string; small: string; isAverage: boolean } {
  const avg = typeof avg30dBps === "number" && Number.isFinite(avg30dBps) ? avg30dBps : null;
  const today = typeof todayBps === "number" && Number.isFinite(todayBps) ? todayBps : null;
  if (avg !== null) return { big: rateText(avg), small: today !== null ? `Today ${rateText(today)}` : "30-day avg", isAverage: true };
  if (today !== null) return { big: rateText(today), small: "Today · no 30-day avg yet", isAverage: false };
  return { big: rateText(null), small: "", isAverage: false };
}

/** RM 1,000 in sen: the example amount for the "before you deposit" estimate. */
export const EXAMPLE_PRINCIPAL_SEN = 100_000n;

export const ESTIMATE_NOTE = "Estimate. Rates change; not guaranteed.";

/**
 * Interest on `principalSen` over a year at `rateBps`, in sen, rounded down.
 * Integer maths only. Earn is in USDC, so this assumes the ringgit rate stays
 * where it is today; the screens label it an estimate.
 */
export function yearlyEarnSen(principalSen: bigint, rateBps: number): bigint {
  if (principalSen <= 0n || !Number.isFinite(rateBps) || rateBps <= 0) return 0n;
  return (principalSen * BigInt(Math.round(rateBps))) / 10_000n;
}

/** "About RM 32.50 a year on RM 1,000 at today's rate" (whole ringgit for the example amount). */
export function exampleEstimateText(rateBps: number): string {
  const whole = (EXAMPLE_PRINCIPAL_SEN / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `About ${formatRinggit(yearlyEarnSen(EXAMPLE_PRINCIPAL_SEN, rateBps))} a year on RM ${whole} at today's rate`;
}

/** The same estimate for one day (year / 365), in sen, rounded down. */
export function dailyEarnSen(principalSen: bigint, rateBps: number): bigint {
  if (principalSen <= 0n || !Number.isFinite(rateBps) || rateBps <= 0) return 0n;
  return (principalSen * BigInt(Math.round(rateBps))) / (10_000n * 365n);
}

/** The quiet line under every Earn main card. */
export const EARN_TRUST = "In your own wallet · you sign every move · withdraw any time";

/** Vaults you can look at but not deposit into from Splash. None since round 1. */
export const COMPARE_ONLY_COUNT = VAULTS.filter((v) => !v.actionable).length;

export type EarnBlock = { kind: "loading" } | { kind: "error" } | { kind: "mainnet" } | { kind: "signin" } | { kind: "no-signin" } | { kind: "no-position" } | null;

/**
 * Why the Add / Withdraw buttons are off, most important first. Null when both
 * are on. "no-position" only switches Withdraw off.
 */
export function earnBlock(s: { loading: boolean; error: boolean; live: boolean; signedIn: boolean; signInConfigured: boolean; positionBase: bigint }): EarnBlock {
  if (s.loading) return { kind: "loading" };
  if (s.error) return { kind: "error" };
  if (!s.live) return { kind: "mainnet" };
  if (!s.signedIn) return s.signInConfigured ? { kind: "signin" } : { kind: "no-signin" };
  if (s.positionBase <= 0n) return { kind: "no-position" };
  return null;
}

export const EARN_BLOCK_TEXT: Record<Exclude<NonNullable<EarnBlock>["kind"], "loading">, string> = {
  error: "Earn is paused while the rate is unavailable",
  mainnet: "Earn works on mainnet only",
  signin: "Sign in to add USDC",
  // Shown when the sign-in provider isn't configured on this deployment.
  "no-signin": "Sign-in is unavailable right now",
  "no-position": "Nothing in Earn to withdraw yet",
};

/** Newest DeFiLlama point across the vaults, else when the server fetched. */
export function yieldsAsOf(res: Pick<YieldsResponse, "vaults" | "asOf"> | null | undefined): string | null {
  if (!res) return null;
  const times = res.vaults.map((v) => (v.asOf ? Date.parse(v.asOf) : NaN)).filter((t) => Number.isFinite(t));
  if (times.length > 0) return new Date(Math.max(...times)).toISOString();
  return Number.isFinite(Date.parse(res.asOf)) ? res.asOf : null;
}

/** "updated 2h ago" from an ISO time. Null when there's no usable time. */
export function updatedAgo(iso: string | null | undefined, now: number): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const mins = Math.floor((now - t) / 60_000);
  if (mins < 1) return "updated just now";
  if (mins < 60) return `updated ${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return `updated ${hours}h ago`;
  return `updated ${Math.floor(hours / 24)}d ago`;
}

/** How the risk tiers are set, in plain words (Explore → How we rate risk). */
export const RISK_BASIS =
  "Splashz sets each tier by hand from three things: where the yield comes from, how easily you can take your money out, and how many protocols or parties your money depends on. It's our judgement, not an official rating, and not financial advice.";

export const RISK_MEANING: Record<VaultRisk, string> = {
  lower: "Lending a major stablecoin on a large lending protocol. Borrowers pay the interest, and you can usually withdraw any time.",
  medium: "One more layer between you and the yield: tokenised US Treasuries, or loans backed by another yield token. Getting out can depend on the market having cash.",
  higher: "Private credit: loans to real-world borrowers. Higher yield, harder to value, and harder to exit quickly.",
};

export const RISK_ALL_CAN_LOSE = "Every tier can lose money, lower risk included.";

/** ", 6 Dec 2026, 10:21 am" from the server's read time, or nothing if it didn't say. */
export function asOfText(iso: string | null | undefined): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(t)) return "";
  // Date, no clock time. The rate is a 30-day mean of DeFiLlama points, so
  // "7:01 am" claimed a precision the number does not have, and the extra
  // words pushed the line onto a third row on a 390px screen. The copy rule
  // asks for the source and the date, which is what is left.
  return `, ${new Date(t).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" })}`;
}
