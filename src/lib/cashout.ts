import type { TokenSymbol } from "@/lib/solana/tokens";

// Cash out to my own exchange account (spec 5.3a, D32–D34). The user sends
// from their wallet to their own Hata or BLOX deposit address; the exchange
// pays RM out to their bank. Splash only builds the transfer they sign.
//
// Accepted tokens per exchange are the ones confirmed on Solana (spec 12,
// open check 1 and 10). Change this table, not the screens, when that moves.

export type ExchangeId = "hata" | "blox";

export interface ExchangeRule {
  id: ExchangeId;
  name: string;
  /** Tokens this exchange accepts as Solana deposits. */
  accepts: TokenSymbol[];
  /** Whether deposits need a memo/tag. "optional" = store it if the exchange shows one. */
  memo: "required" | "optional" | "none";
  /** One-line "what happens next" after the send. */
  next: string;
  routeNote: string;
}

export const EXCHANGES: Record<ExchangeId, ExchangeRule> = {
  hata: {
    id: "hata",
    name: "Hata",
    accepts: ["USDC", "USDT"],
    memo: "optional",
    next: "Withdraw RM to your bank or Touch 'n Go in the Hata app.",
    routeNote: "RM to bank or Touch 'n Go",
  },
  blox: {
    id: "blox",
    name: "BLOX",
    accepts: ["MYRC"],
    memo: "optional",
    next: "Redeem MYRC for RM 1:1 in the BLOX app.",
    routeNote: "MYRC redeemed 1:1",
  },
};

/** First send to a newly saved address is capped so a wrong address costs little. */
export const FIRST_SEND_CAP_SEN = 2_000n;
export const MEMO_MAX = 64;

export interface CashOutInput {
  cluster: "devnet" | "mainnet-beta";
  exchange: ExchangeId;
  symbol: TokenSymbol;
  amountSen: bigint;
  firstSendDone: boolean;
  memo: string | null;
}

export type CashOutCheck = { ok: true } | { ok: false; code: "network" | "token" | "memo" | "first-send" | "amount"; reason: string };

export function checkCashOut(i: CashOutInput): CashOutCheck {
  const ex = EXCHANGES[i.exchange];
  if (i.cluster !== "mainnet-beta") {
    return { ok: false, code: "network", reason: `Cash out works on mainnet only. ${ex.name} doesn't take devnet tokens.` };
  }
  if (!ex.accepts.includes(i.symbol)) {
    return { ok: false, code: "token", reason: `${ex.name} doesn't accept this token on Solana.` };
  }
  if (ex.memo === "required" && !i.memo) {
    return { ok: false, code: "memo", reason: `${ex.name} needs the memo from its deposit screen. Add it to your saved address.` };
  }
  if (i.amountSen <= 0n) return { ok: false, code: "amount", reason: "Enter an amount." };
  if (!i.firstSendDone && i.amountSen > FIRST_SEND_CAP_SEN) {
    return {
      ok: false,
      code: "first-send",
      reason: `Your first send to ${ex.name} is capped at RM 20, so we can check the address works.`,
    };
  }
  return { ok: true };
}

/** Memo as typed on the exchange's deposit screen: trimmed, printable, short. */
export function cleanMemo(input: string | null | undefined): string | null {
  const m = (input ?? "").trim();
  if (!m) return null;
  if (m.length > MEMO_MAX || !/^[\x20-\x7e]+$/.test(m)) throw new Error("bad memo");
  return m;
}

export function last4(address: string): string {
  return address.slice(-4);
}
