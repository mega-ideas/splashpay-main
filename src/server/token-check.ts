import "server-only";
import { cgFetch, getFx, type Fetched } from "@/server/coingecko";
import { formatRinggit } from "@/lib/money";
import { tokensFor } from "@/lib/solana/tokens";

/**
 * The checks shown before a person spends money on a token.
 *
 * This is a gate on a money action, not a portfolio view: the question it
 * answers is "if I buy this, can I get out again, and can anyone take it from
 * me", and its output decides whether a slide-to-pay is enabled.
 *
 * Every field CoinGecko gives is treated as possibly absent, and a missing
 * field is "unknown", never "safe". That rule is the whole design: a token
 * CoinGecko knows nothing about is exactly the kind you should be careful
 * with, so silence has to count against it rather than for it.
 */

// CoinGecko returns these three as STRINGS - "yes", "no" or "unknown" - not
// booleans, which was worth checking against a live response rather than
// assuming: read as a boolean, "yes" and "unknown" are both truthy and "no"
// is a non-empty string too, so every token would have come out the same.
export type Flag = "yes" | "no" | "unknown";

const flag = (v: unknown): Flag => (v === "yes" ? "yes" : v === "no" ? "no" : "unknown");

/**
 * Issuers of these keep mint and freeze authority by design, and are
 * regulated for it, so neither counts against them.
 *
 * Taken from the app's own mainnet token list rather than retyped here. An
 * allowlist is the one place a wrong address really costs: whatever token
 * sits at a mint on this list is excused the two checks that catch a rug,
 * so a second hand-written copy that drifts from the real one is a hole.
 * XSGD and XUSD are deliberately absent - this repo has no verified mint
 * for either, and a guessed address here would be worse than no entry.
 */
export const STABLECOIN_MINTS = new Set(tokensFor("mainnet-beta").map((t) => t.mint));

/** Thresholds, in one place so the tests and the copy cannot drift apart. */
export const RULES = {
  /** Below this much tradable depth, you cannot reliably get out. */
  minLiquidityUsd: 50_000,
  /** Above this share, a handful of wallets can move the price. */
  maxTop10Pct: 50,
  /** A pool younger than this has no track record. */
  minPoolAgeDays: 7,
  /** Above this share of 24 h trades being sells, people are leaving. */
  maxSellSharePct: 65,
  /** CoinGecko's own GT score, 0-100. */
  minGtScore: 40,
} as const;

export interface TokenCheck {
  mint: string;
  name: string | null;
  symbol: string | null;
  /** Set when the mint asked about is a devnet mirror of a mainnet token. */
  checkedMint: string;
  mintAuthority: Flag;
  freezeAuthority: Flag;
  honeypot: Flag;
  gtScore: number | null;
  holdersCount: number | null;
  top10Pct: number | null;
  liquidityUsd: number | null;
  /** Age in days of the OLDEST top pool: the token's best case. */
  oldestPoolDays: number | null;
  sellSharePct: number | null;
  poolCount: number;
  isStablecoin: boolean;
  asOf: string;
  stale: boolean;
}

export type Verdict = "cant-use" | "careful" | "looks-ok";

export interface Line {
  id: string;
  /** true good, false bad, null unknown. */
  ok: boolean | null;
  text: string;
  /** Lines that decided the verdict come first. */
  weight: number;
}

export interface VerdictResult {
  verdict: Verdict;
  lines: Line[];
}

interface InfoAttrs {
  name?: string | null;
  symbol?: string | null;
  gt_score?: number | null;
  mint_authority?: string | null;
  freeze_authority?: string | null;
  is_honeypot?: string | null;
  holders?: { count?: number | null; distribution_percentage?: { top_10?: string | null } | null } | null;
}

interface PoolAttrs {
  pool_created_at?: string | null;
  reserve_in_usd?: string | null;
  transactions?: { h24?: { buys?: number | null; sells?: number | null } | null } | null;
}

interface TokenAttrs {
  name?: string | null;
  symbol?: string | null;
  total_reserve_in_usd?: string | null;
}

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};

/** Gather every signal for one mint. Any part may be missing; none may throw. */
export async function getTokenCheck(mint: string): Promise<TokenCheck> {
  const path = encodeURIComponent(mint);
  const settled = await Promise.allSettled([
    cgFetch<{ data?: { attributes?: InfoAttrs } }>(`/onchain/networks/solana/tokens/${path}/info`, { ttlMs: 60_000 }),
    cgFetch<{ data?: { attributes?: TokenAttrs }; included?: Array<{ type?: string; attributes?: PoolAttrs }> }>(
      `/onchain/networks/solana/tokens/${path}?include=top_pools`,
      { ttlMs: 60_000 },
    ),
  ]);

  const infoRes = settled[0].status === "fulfilled" ? settled[0].value : null;
  const tokRes = settled[1].status === "fulfilled" ? settled[1].value : null;
  const info = infoRes?.value.data?.attributes ?? {};
  const tok = tokRes?.value.data?.attributes ?? {};
  const pools = (tokRes?.value.included ?? []).filter((x) => x.type === "pool").map((x) => x.attributes ?? {});

  // The oldest of the top pools, which is the token's best case: if even that
  // one is young, there is no track record to read. Taking the newest would
  // punish a healthy token for gaining a pool yesterday.
  //
  // This is pool age, NOT token age, and the copy says so. Checked against
  // live data: wrapped SOL has traded for years, but every pool CoinGecko
  // returns among its busiest is days old, because Solana liquidity moves
  // between pools constantly. "Trading for 6 days" would have been a plain
  // falsehood about one of the oldest tokens on the chain.
  const ages = pools
    .map((p) => (p.pool_created_at ? (Date.now() - Date.parse(p.pool_created_at)) / 86_400_000 : null))
    .filter((d): d is number => d !== null && Number.isFinite(d));

  // Sell pressure from the deepest pool, which is where most people trade.
  const deepest = pools.slice().sort((a, b) => (num(b.reserve_in_usd) ?? 0) - (num(a.reserve_in_usd) ?? 0))[0];
  const h24 = deepest?.transactions?.h24;
  const buys = typeof h24?.buys === "number" ? h24.buys : null;
  const sells = typeof h24?.sells === "number" ? h24.sells : null;
  const trades = buys !== null && sells !== null ? buys + sells : null;

  const asOf = infoRes?.asOf ?? tokRes?.asOf ?? new Date();

  return {
    mint,
    checkedMint: mint,
    name: info.name ?? tok.name ?? null,
    symbol: info.symbol ?? tok.symbol ?? null,
    mintAuthority: flag(info.mint_authority),
    freezeAuthority: flag(info.freeze_authority),
    honeypot: flag(info.is_honeypot),
    gtScore: typeof info.gt_score === "number" ? info.gt_score : null,
    holdersCount: typeof info.holders?.count === "number" ? info.holders.count : null,
    top10Pct: num(info.holders?.distribution_percentage?.top_10),
    liquidityUsd: num(tok.total_reserve_in_usd),
    oldestPoolDays: ages.length ? Math.max(...ages) : null,
    sellSharePct: trades && trades > 0 && sells !== null ? (sells / trades) * 100 : null,
    poolCount: pools.length,
    isStablecoin: STABLECOIN_MINTS.has(mint),
    asOf: asOf.toISOString(),
    stale: Boolean(infoRes?.stale || tokRes?.stale),
  };
}

/**
 * The verdict. Pure and deterministic: same check in, same verdict out, with
 * no clock and no network, which is what makes it testable rule by rule.
 */
export function verdict(c: TokenCheck, myrPerUsd: number | null = null): VerdictResult {
  const lines: Line[] = [];
  let red = false;
  let amber = false;

  const rm = (usd: number) => (myrPerUsd ? formatRinggit(BigInt(Math.round(usd * myrPerUsd * 100))) : `US$${Math.round(usd).toLocaleString("en-MY")}`);

  // --- Can you sell it at all --------------------------------------------
  if (c.honeypot === "yes") {
    red = true;
    lines.push({ id: "trap", ok: false, text: "Looks like a token you can buy but not sell", weight: 100 });
  } else if (c.honeypot === "no") {
    lines.push({ id: "trap", ok: true, text: "You can sell it after you buy it", weight: 10 });
  } else if (c.isStablecoin) {
    lines.push({ id: "trap", ok: true, text: "You can sell it after you buy it", weight: 10 });
  } else {
    amber = true;
    lines.push({ id: "trap", ok: null, text: "We can't tell whether you'd be able to sell it", weight: 60 });
  }

  // --- Depth -------------------------------------------------------------
  if (c.poolCount === 0) {
    red = true;
    lines.push({ id: "liquidity", ok: false, text: "Nowhere to trade this token", weight: 99 });
  } else if (c.liquidityUsd === null) {
    amber = true;
    lines.push({ id: "liquidity", ok: null, text: "We can't tell how easy this is to sell", weight: 58 });
  } else if (c.liquidityUsd < RULES.minLiquidityUsd) {
    red = true;
    lines.push({ id: "liquidity", ok: false, text: `Hard to sell: only ${rm(c.liquidityUsd)} can trade`, weight: 98 });
  } else {
    lines.push({ id: "liquidity", ok: true, text: `Easy to sell: ${rm(c.liquidityUsd)} can trade`, weight: 20 });
  }

  // --- Freezing ----------------------------------------------------------
  //
  // The allowlisted stablecoins keep BOTH authorities by design: a coin
  // backed by dollars in a bank has to be minted when someone pays in and
  // burned when they cash out, and its issuer is regulated into being able to
  // freeze it. Flagging that is not caution, it is noise - and USDC is what
  // this app settles in, so a "Careful" on it would teach people to ignore
  // the chip on the tokens where it matters.
  if (c.freezeAuthority === "yes" && c.isStablecoin) {
    lines.push({ id: "freeze", ok: true, text: "The issuer can freeze this coin, as with all regulated stablecoins", weight: 15 });
  } else if (c.freezeAuthority === "yes") {
    red = true;
    lines.push({ id: "freeze", ok: false, text: "Someone can freeze this token in your wallet", weight: 97 });
  } else if (c.freezeAuthority === "no") {
    lines.push({ id: "freeze", ok: true, text: "Nobody can freeze this token in your wallet", weight: 12 });
  } else {
    amber = true;
    lines.push({ id: "freeze", ok: null, text: "We can't tell whether someone can freeze this token", weight: 56 });
  }

  // --- Supply ------------------------------------------------------------
  if (c.mintAuthority === "yes" && c.isStablecoin) {
    lines.push({ id: "supply", ok: true, text: "The issuer creates and destroys this coin as people pay in and cash out", weight: 14 });
  } else if (c.mintAuthority === "yes") {
    amber = true;
    lines.push({ id: "supply", ok: false, text: "Someone can still create more of this token", weight: 70 });
  } else if (c.mintAuthority === "no") {
    lines.push({ id: "supply", ok: true, text: "Supply is fixed: nobody can create more", weight: 11 });
  } else {
    amber = true;
    lines.push({ id: "supply", ok: null, text: "We can't tell whether more can be created", weight: 55 });
  }

  // --- Who holds it ------------------------------------------------------
  if (c.top10Pct === null) {
    amber = true;
    lines.push({ id: "holders", ok: null, text: "We can't tell who holds this token", weight: 54 });
  } else if (c.top10Pct > RULES.maxTop10Pct) {
    amber = true;
    lines.push({ id: "holders", ok: false, text: `Top 10 wallets hold ${Math.round(c.top10Pct)}%: a few people can move the price`, weight: 69 });
  } else {
    lines.push({ id: "holders", ok: true, text: `Top 10 wallets hold ${Math.round(c.top10Pct)}%`, weight: 9 });
  }

  // --- Age ---------------------------------------------------------------
  if (c.oldestPoolDays === null) {
    amber = true;
    lines.push({ id: "age", ok: null, text: "We can't tell how long this has been trading", weight: 53 });
  } else if (c.oldestPoolDays < RULES.minPoolAgeDays) {
    amber = true;
    lines.push({ id: "age", ok: false, text: `Its busiest trading pools opened ${Math.max(0, Math.floor(c.oldestPoolDays))} days ago`, weight: 68 });
  } else {
    lines.push({ id: "age", ok: true, text: `Trading steadily for ${Math.floor(c.oldestPoolDays)} days`, weight: 8 });
  }

  // --- Which way people are going ----------------------------------------
  if (c.sellSharePct === null) {
    amber = true;
    lines.push({ id: "selling", ok: null, text: "We can't tell which way people are trading it", weight: 52 });
  } else if (c.sellSharePct > RULES.maxSellSharePct) {
    amber = true;
    lines.push({ id: "selling", ok: false, text: `Last 24 h: ${Math.round(c.sellSharePct)}% selling`, weight: 67 });
  } else {
    lines.push({ id: "selling", ok: true, text: `Last 24 h: ${Math.round(c.sellSharePct)}% selling`, weight: 7 });
  }

  // --- CoinGecko's own score ---------------------------------------------
  if (c.gtScore === null) {
    amber = true;
    lines.push({ id: "score", ok: null, text: "CoinGecko has no score for this token", weight: 51 });
  } else if (c.gtScore < RULES.minGtScore) {
    amber = true;
    lines.push({ id: "score", ok: false, text: `CoinGecko scores it ${Math.round(c.gtScore)} out of 100`, weight: 66 });
  } else {
    lines.push({ id: "score", ok: true, text: `CoinGecko scores it ${Math.round(c.gtScore)} out of 100`, weight: 6 });
  }

  lines.sort((a, b) => b.weight - a.weight);
  return { verdict: red ? "cant-use" : amber ? "careful" : "looks-ok", lines };
}

/** The check plus its verdict, with RM figures where CoinGecko gives a rate. */
export async function checkToken(mint: string): Promise<TokenCheck & VerdictResult> {
  const check = await getTokenCheck(mint);
  let myrPerUsd: number | null = null;
  try {
    const fx = await getFx();
    myrPerUsd = Number(fx.myrPerUsdc) / 1e8;
  } catch {
    // RM is nicer, US$ is honest; a missing rate is not worth failing over.
  }
  return { ...check, ...verdict(check, myrPerUsd) };
}

export type { Fetched };
