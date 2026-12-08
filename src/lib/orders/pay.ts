// Pay-token maths and labels for the café flow. Money stays integers: token
// base units and sen as bigint, rates as RM per 1 token in millionths.

import { formatUnits, RATE_SCALE } from "@/lib/money";

export type PaySymbol = "USDC" | "MYRC";
export const PAY_SYMBOLS: readonly PaySymbol[] = ["MYRC", "USDC"];

export function isPaySymbol(v: unknown): v is PaySymbol {
  return v === "USDC" || v === "MYRC";
}

/** RM per token in millionths. MYRC is the ringgit at par: 1 MYRC = RM 1. */
export const RATE_MICRO_SCALE = 1_000_000n;
export const MYRC_PAR_RATE_MICRO = RATE_MICRO_SCALE;

/** A 1e8 fixed-point rate (CoinGecko MYR per USD) to millionths, rounded half up. */
export function rateMicroFromFixed(rateFixed: bigint): bigint {
  if (rateFixed <= 0n) throw new Error("bad rate");
  const div = RATE_SCALE / RATE_MICRO_SCALE;
  return (rateFixed + div / 2n) / div;
}

/**
 * "4.19" or "1.000": RM per token for display. At least `minFraction`
 * places, trailing zeros past that trimmed, at most 4.
 */
export function formatRateMicro(rateMicro: bigint, minFraction = 2): string {
  const [whole, frac = ""] = formatUnits(rateMicro, 6, 4).split(".");
  let f = frac.replace(/0+$/, "");
  if (f.length < minFraction) f = f.padEnd(minFraction, "0");
  return f ? `${whole}.${f}` : whole!;
}

/** "1 USDC = RM 4.19", "1 MYRC = RM 1.000". */
export function rateLine(symbol: string, rateMicro: bigint): string {
  return `1 ${symbol} = RM ${formatRateMicro(rateMicro, symbol === "MYRC" ? 3 : 2)}`;
}

/** Can a balance cover this payment? Unknown balances aren't blocked here; the test run checks. */
export function canAfford(balanceBase: bigint | null, amountBase: bigint): boolean {
  return balanceBase === null || balanceBase >= amountBase;
}

interface TokenBalanceRow {
  mint: string;
  owner?: string | null;
  uiTokenAmount: { amount: string };
}

/**
 * How much of `mint` the payer's token accounts lost in a transaction (pre
 * minus post), or null if it can't be told. Used to record what a customer
 * actually paid, e.g. the exact USDC a swap took.
 */
export function payerSpent(
  observed: { preTokenBalances: readonly TokenBalanceRow[]; postTokenBalances: readonly TokenBalanceRow[] },
  payer: string,
  mint: string,
): bigint | null {
  const sum = (rows: readonly TokenBalanceRow[]) => {
    let total = 0n;
    let seen = false;
    for (const r of rows) {
      if (r.mint !== mint || r.owner !== payer) continue;
      total += BigInt(r.uiTokenAmount.amount);
      seen = true;
    }
    return seen ? total : null;
  };
  const pre = sum(observed.preTokenBalances);
  const post = sum(observed.postTokenBalances) ?? 0n;
  if (pre === null) return null;
  const spent = pre - post;
  return spent > 0n ? spent : null;
}

/** Takeaway orders use the table value "takeaway": /m/<shop>/t/takeaway. */
export const TAKEAWAY = "takeaway";

export function isTakeaway(table: string): boolean {
  return table.toLowerCase() === TAKEAWAY;
}

/** "Table 7" or "Takeaway". */
export function tableLabel(table: string): string {
  return isTakeaway(table) ? "Takeaway" : `Table ${table}`;
}

// Times are shown in Malaysia time (UTC+8, no DST), formatted by hand so the
// server and the browser always print the same text.
const MYT_OFFSET_MS = 8 * 3600_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function myt(iso: string): Date | null {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t + MYT_OFFSET_MS) : null;
}

/** "9:10 am" in Malaysia time. */
export function formatMytTime(iso: string): string {
  const d = myt(iso);
  if (!d) return "";
  const h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, "0");
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? "am" : "pm"}`;
}

/** "4 Dec 2026, 9:10 am" in Malaysia time. */
export function formatMytDateTime(iso: string): string {
  const d = myt(iso);
  if (!d) return "";
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${formatMytTime(iso)}`;
}

/**
 * "Shop wallet matches Splash Menus listing": the wallet Splash sends to must
 * be the settlement wallet registered for the shop on-chain, and the shop live.
 */
export function shopListingCheck(
  onchain: { settlementWallet: string; status: "live" | "suspended" } | null,
  wallet: string,
  /** Does the shop wallet's token account for the settle token exist? undefined = not checked. */
  settleAccountExists?: boolean,
): { ok: boolean; detail: string } {
  if (!onchain) return { ok: false, detail: "This shop isn't on the Splashz Menus listing yet" };
  if (onchain.settlementWallet !== wallet) return { ok: false, detail: "Shop wallet doesn't match its Splashz Menus listing" };
  if (onchain.status !== "live") return { ok: false, detail: "This shop is paused on Splashz Menus" };
  // The pay instruction sends to the shop's own token account and never
  // creates it (so the customer never pays the shop's rent).
  if (settleAccountExists === false) return { ok: false, detail: "This shop's wallet can't receive payments yet" };
  return { ok: true, detail: "Shop wallet matches Splashz Menus listing" };
}

/**
 * Base units to a display amount rounded UP to `places`, for "at most"
 * figures that must never understate: 4_471_201 (6 dp) -> "4.48".
 */
export function formatUnitsCeil(base: bigint, decimals: number, places = 2): string {
  if (places >= decimals) return formatUnits(base, decimals, decimals);
  const step = 10n ** BigInt(decimals - places);
  const up = ((base + step - 1n) / step) * step;
  return formatUnits(up, decimals, places);
}
