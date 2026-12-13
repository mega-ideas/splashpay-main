import { z } from "zod";

/**
 * Tokenized funds on Solana (14 Dec 2026).
 *
 * The ask was for "a Shariah fund, a tokenized bond fund" in Earn. Half of
 * that exists and half does not, and this file is honest about which:
 *
 *  - Tokenized bond funds are real. Four US Treasury and government money
 *    funds have live tokens on Solana, run by managers whose names are on the
 *    prospectus. They are listed here with the rate DeFiLlama reads for each.
 *  - A Shariah fund is not. Every DeFiLlama pool on Solana was searched for
 *    sukuk, Islamic, Shariah and halal on 14 Dec 2026 and nothing matched.
 *    The screen says so rather than inventing one.
 *
 * Nothing here moves money. Splashz cannot buy a fund, hold one, or take an
 * order for one; each row is a link to the issuer's own page. That is not a
 * limitation to apologise for - these are securities, Splashz is not a dealer
 * in them, and a buy button would be the lie.
 *
 * Every one of these funds holds interest-bearing government debt. We hold
 * them to the same standard as our own Earn screen and say so in the same
 * words, rather than hiding behind "no ruling yet": a fund whose whole return
 * is coupon interest is not a Shariah question we get to leave open.
 */

/** Who the issuer will sell to. */
export type FundAccess = "open" | "qualified";

export const FUND_ACCESS_LABEL: Record<FundAccess, string> = {
  open: "Open to eligible non-US investors",
  qualified: "Qualified purchasers only",
};

export interface TokenizedFund {
  id: string;
  /** The token's ticker on Solana. */
  symbol: string;
  /** The fund's own name, as the issuer writes it. */
  name: string;
  /** Who runs the money. */
  manager: string;
  /** What it holds, in a few words. */
  holds: string;
  access: FundAccess;
  /** The smallest cheque the issuer states, in whole US dollars. Null when the issuer states none, or none we could verify. */
  minimumUsd: number | null;
  /** DeFiLlama pool id (yields.llama.fi/chart/<pool>). */
  pool: string;
  /** The issuer's own page. Every one of these was fetched on 14 Dec 2026 and answered 200. */
  url: string;
}

/**
 * Checked against DeFiLlama's Solana pools on 14 Dec 2026: each of these is
 * a live pool on chain "Solana", not a bridged listing or a liquidity pool
 * holding the token. Ordered as a person would care - the one they could
 * actually buy first, then by size.
 */
export const TOKENIZED_FUNDS: readonly TokenizedFund[] = [
  {
    id: "usdy",
    symbol: "USDY",
    name: "US Dollar Yield",
    manager: "Ondo",
    holds: "Short-term US Treasuries and bank deposits",
    access: "open",
    minimumUsd: null,
    pool: "00b83068-9f87-4411-b5d7-5d2ff48c40c4",
    url: "https://ondo.finance/usdy",
  },
  {
    id: "buidl",
    symbol: "BUIDL",
    name: "USD Institutional Digital Liquidity Fund",
    manager: "BlackRock",
    holds: "Cash, US Treasury bills and repo",
    access: "qualified",
    minimumUsd: 5_000_000,
    pool: "590d770e-ed5d-4c8d-ad96-5178c2072295",
    url: "https://securitize.io/blackrock/buidl",
  },
  {
    id: "vbill",
    symbol: "VBILL",
    name: "VanEck Treasury Fund",
    manager: "VanEck",
    holds: "US Treasury bills, 397 days or less",
    access: "qualified",
    minimumUsd: null,
    pool: "5857cb89-c6e0-4a53-84b3-9e4d3135fbb5",
    url: "https://securitize.io/primary-market/vaneck-vbill",
  },
  {
    id: "ustb",
    symbol: "USTB",
    name: "Short Duration US Government Securities Fund",
    manager: "Invesco",
    holds: "Short-duration US government securities",
    access: "qualified",
    minimumUsd: 100_000,
    pool: "9ad71299-9318-47b3-9a5a-bbe67c5121bf",
    url: "https://superstate.com/assets/ustb",
  },
];

export const FUND_POOLS: readonly string[] = TOKENIZED_FUNDS.map((f) => f.pool);

/**
 * What it takes to get in, in one line. The minimum is the part that decides
 * it for almost everyone, so it leads when there is one.
 */
export function accessLine(fund: Pick<TokenizedFund, "access" | "minimumUsd">): string {
  const who = FUND_ACCESS_LABEL[fund.access];
  if (fund.minimumUsd === null) return fund.access === "open" ? `${who} · no minimum` : who;
  return `${who} · from ${minimumText(fund.minimumUsd)}`;
}

/** A whole-dollar minimum, short enough to sit on one line: $100,000 or $5m. */
export function minimumText(usd: number): string {
  if (!Number.isFinite(usd) || usd < 0) return "—";
  if (usd >= 1_000_000) {
    const m = usd / 1_000_000;
    return `$${Number.isInteger(m) ? m : m.toFixed(1)}m`;
  }
  return `$${group(Math.round(usd))}`;
}

function group(n: number): string {
  const d = n.toString();
  let out = "";
  for (let i = 0; i < d.length; i++) {
    if (i > 0 && (d.length - i) % 3 === 0) out += ",";
    out += d[i];
  }
  return out;
}

/**
 * True when a person using Splashz in Malaysia could plausibly buy it at all.
 * Not advice and not an eligibility check - the issuer decides that - but the
 * difference between "you could look into this" and "this is not for you" is
 * the single most useful thing the screen can tell someone, and burying a
 * $5,000,000 minimum three taps away would waste their time.
 */
export function withinReach(fund: Pick<TokenizedFund, "access">): boolean {
  return fund.access === "open";
}

export const fundIdSchema = z.enum(["usdy", "buidl", "vbill", "ustb"]);

export function fundById(id: string): TokenizedFund | null {
  return TOKENIZED_FUNDS.find((f) => f.id === id) ?? null;
}
