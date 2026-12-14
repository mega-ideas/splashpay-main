import { orderPaidFromLogs } from "@/lib/solana/splash-pay";

// Decide whether a confirmed transaction pays a given order. Two independent
// proofs must agree: the program's OrderPaid event for exactly this order,
// and the shop's own token balance rising by at least the amount.

export interface ExpectedPayment {
  programId: string;
  onchainShop: string;
  orderSeq: number;
  settleMint: string;
  settleAmountBase: bigint;
  settlementWallet: string;
  /**
   * The wallet the order expects to be paid from, or null when the order is
   * open: a QR anyone may settle, where the intent carries the program's
   * "any payer" pubkey and the payer isn't known until someone scans it.
   */
  payer: string | null;
}

export interface TokenBalanceRow {
  accountIndex: number;
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string };
}

export interface ObservedTransaction {
  err: unknown;
  logs: readonly string[];
  preTokenBalances: readonly TokenBalanceRow[];
  postTokenBalances: readonly TokenBalanceRow[];
}

export type VerifyResult =
  | { ok: true }
  | {
      ok: false;
      reason: "failed" | "no-event" | "wrong-order" | "wrong-mint" | "underpaid" | "wrong-payer" | "no-balance-change";
    };

function balanceOf(rows: readonly TokenBalanceRow[], owner: string, mint: string): bigint {
  let total = 0n;
  for (const r of rows) if (r.owner === owner && r.mint === mint) total += BigInt(r.uiTokenAmount.amount);
  return total;
}

export function verifyPayment(tx: ObservedTransaction, want: ExpectedPayment): VerifyResult {
  if (tx.err) return { ok: false, reason: "failed" };

  const events = orderPaidFromLogs(tx.logs, want.programId);
  if (events.length === 0) return { ok: false, reason: "no-event" };
  const ev = events.find((e) => e.shop === want.onchainShop && e.orderSeq === want.orderSeq);
  if (!ev) return { ok: false, reason: "wrong-order" };
  if (ev.mint !== want.settleMint) return { ok: false, reason: "wrong-mint" };
  if (ev.amount < want.settleAmountBase) return { ok: false, reason: "underpaid" };
  if (want.payer !== null && ev.payer !== want.payer) return { ok: false, reason: "wrong-payer" };
  if (ev.settlementWallet !== want.settlementWallet) return { ok: false, reason: "wrong-order" };

  const delta =
    balanceOf(tx.postTokenBalances, want.settlementWallet, want.settleMint) -
    balanceOf(tx.preTokenBalances, want.settlementWallet, want.settleMint);
  if (delta <= 0n) return { ok: false, reason: "no-balance-change" };
  if (delta < want.settleAmountBase) return { ok: false, reason: "underpaid" };
  return { ok: true };
}

export const VERIFY_MESSAGES: Record<Exclude<VerifyResult, { ok: true }>["reason"], string> = {
  failed: "The transaction failed on Solana. No money moved.",
  "no-event": "That transaction isn't a Splashz payment.",
  "wrong-order": "That payment is for a different order.",
  "wrong-mint": "That payment used a token this shop doesn't take.",
  underpaid: "That payment is less than the bill.",
  "wrong-payer": "That payment came from a different wallet.",
  "no-balance-change": "The shop's balance didn't change.",
};
