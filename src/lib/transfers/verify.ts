import type { ObservedTransaction, TokenBalanceRow } from "@/lib/orders/verify";

// Did a confirmed transaction move `amount` of `mint` from `from` to
// `toOwner`? Judged by the token balances the chain reports before and after,
// so the check doesn't trust anything the client says.

export interface ExpectedTransfer {
  from: string;
  toOwner: string;
  mint: string;
  amountBase: bigint;
}

export type TransferCheck = { ok: true } | { ok: false; reason: "failed" | "not-received" | "not-sent" | "same-wallet" };

function total(rows: readonly TokenBalanceRow[], owner: string, mint: string): bigint {
  let t = 0n;
  for (const r of rows) if (r.owner === owner && r.mint === mint) t += BigInt(r.uiTokenAmount.amount);
  return t;
}

export function verifyTransfer(tx: ObservedTransaction, want: ExpectedTransfer): TransferCheck {
  if (want.from === want.toOwner) return { ok: false, reason: "same-wallet" };
  if (tx.err !== null && tx.err !== undefined) return { ok: false, reason: "failed" };
  const received = total(tx.postTokenBalances, want.toOwner, want.mint) - total(tx.preTokenBalances, want.toOwner, want.mint);
  if (received !== want.amountBase) return { ok: false, reason: "not-received" };
  const sent = total(tx.preTokenBalances, want.from, want.mint) - total(tx.postTokenBalances, want.from, want.mint);
  if (sent < want.amountBase) return { ok: false, reason: "not-sent" };
  return { ok: true };
}
