// Read-only helpers for the Zeke screen: which token a draft would pay in,
// whether the balance covers it, the /send link for Edit, and the
// "Spending this week" answer. Pure and integer-only, so they are unit tested.

import type { ActivityItem } from "@/lib/activity";
import type { TokenSymbol } from "@/lib/solana/tokens";

export interface BalanceRow {
  symbol: string;
  base: string;
  /** RM value in sen, or null when there's no price. */
  sen: string | null;
}

export interface PayTokenChoice {
  symbol: TokenSymbol;
  /** False when no single balance is known to cover the amount. */
  covered: boolean;
  /** True only when every priced balance is below the amount (a warning is fair). */
  low: boolean;
}

const PAYABLE: readonly TokenSymbol[] = ["USDC", "USDT", "MYRC"];

/**
 * The token a draft pays in: the biggest balance (by RM value) that covers
 * the amount, else the biggest balance, else USDC. A send uses one token, so
 * "low" means no single balance covers it. Unpriced balances never count as
 * low, so the warning only shows when we know.
 */
export function pickPayToken(rows: readonly BalanceRow[], amountSen: bigint, allowed: readonly TokenSymbol[] = PAYABLE): PayTokenChoice {
  const priced = rows
    .filter((r): r is BalanceRow & { symbol: TokenSymbol; sen: string } => allowed.includes(r.symbol as TokenSymbol) && r.sen !== null)
    .map((r) => ({ symbol: r.symbol, sen: BigInt(r.sen) }))
    .sort((a, b) => (b.sen > a.sen ? 1 : b.sen < a.sen ? -1 : 0));
  const covering = priced.find((r) => r.sen >= amountSen);
  if (covering) return { symbol: covering.symbol, covered: true, low: false };
  const unpriced = rows.some((r) => allowed.includes(r.symbol as TokenSymbol) && r.sen === null && BigInt(r.base) > 0n);
  const top = priced.find((r) => r.sen > 0n);
  return { symbol: top?.symbol ?? "USDC", covered: false, low: !unpriced };
}

/** 5000n -> "50.00" (no thousands separator, for a URL). */
export function senToDecimal(sen: bigint): string {
  const abs = sen < 0n ? -sen : sen;
  return `${sen < 0n ? "-" : ""}${abs / 100n}.${(abs % 100n).toString().padStart(2, "0")}`;
}

/** Edit opens Send prefilled: /send?to=aisyah&rm=50.00&token=USDC. */
export function editHref(handle: string, amountSen: bigint | string, token?: TokenSymbol): string {
  const q = new URLSearchParams({ to: handle, rm: senToDecimal(BigInt(amountSen)) });
  if (token) q.set("token", token);
  return `/send?${q.toString()}`;
}

const MYT_OFFSET_MS = 8 * 3600_000;
const DAY_MS = 86_400_000;

/** Monday 00:00 Malaysia time of the week `now` is in, as a UTC Date. */
export function startOfMytWeek(now = new Date()): Date {
  const local = now.getTime() + MYT_OFFSET_MS;
  const midnight = local - (((local % DAY_MS) + DAY_MS) % DAY_MS);
  const weekday = new Date(midnight).getUTCDay(); // 0 = Sunday
  const back = (weekday + 6) % 7;
  return new Date(midnight - back * DAY_MS - MYT_OFFSET_MS);
}

export interface SpendRow {
  kind: "sent" | "order";
  /** "@aisyah" or the shop's name. */
  who: string;
  sen: bigint;
  at: string;
}

export interface WeekSpending {
  sentSen: bigint;
  paidSen: bigint;
  totalSen: bigint;
  /** The three biggest, largest first. */
  top: SpendRow[];
  /** Sends this week with no RM price, left out of the totals. */
  unpriced: number;
}

/**
 * What you sent to people and paid at shops this week (Monday, Malaysia
 * time), from the activity feed. Cash-outs to your own exchange account and
 * money in don't count as spending.
 */
export function spendingThisWeek(items: readonly ActivityItem[], now = new Date()): WeekSpending {
  const since = startOfMytWeek(now).getTime();
  const rows: SpendRow[] = [];
  let unpriced = 0;
  for (const it of items) {
    const t = Date.parse(it.at);
    if (!Number.isFinite(t) || t < since || t > now.getTime() + 60_000) continue;
    if (it.kind === "order") {
      if (it.order.status !== "paid") continue;
      rows.push({ kind: "order", who: it.order.shop.name, sen: BigInt(it.order.totalSen), at: it.at });
    } else if (it.kind === "sent") {
      if (it.sen === null) {
        unpriced += 1;
        continue;
      }
      rows.push({ kind: "sent", who: it.who, sen: BigInt(it.sen), at: it.at });
    }
  }
  const sum = (k: SpendRow["kind"]) => rows.filter((r) => r.kind === k).reduce((a, r) => a + r.sen, 0n);
  const sentSen = sum("sent");
  const paidSen = sum("order");
  const top = [...rows].sort((a, b) => (b.sen > a.sen ? 1 : b.sen < a.sen ? -1 : b.at.localeCompare(a.at))).slice(0, 3);
  return { sentSen, paidSen, totalSen: sentSen + paidSen, top, unpriced };
}

const SPENDING_QUESTION =
  /^(?:(?:hi|hey|ok|okay)\s)?(?:zeke[,:]?\s)?(?:(?:what|how much)\s(?:did|have)\si\s(?:spend|spent)|(?:my\s)?spending|(?:apa|berapa)\s(?:saya|aku)\s(?:dah\s|sudah\s)?belanja|perbelanjaan(?:\ssaya)?)(?:\s(?:this week|minggu ini|so far))?$/;

/**
 * A typed "what did I spend this week?" (or the Malay). Zeke answers it from
 * the activity feed, read-only, instead of parsing it as a payment. Only this
 * week: a question about another period (month, today) isn't matched, so Zeke
 * never answers a different question than the one asked.
 */
export function isSpendingQuestion(text: string): boolean {
  const t = (text ?? "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[?.!,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return t.length > 0 && t.length <= 60 && SPENDING_QUESTION.test(t);
}
