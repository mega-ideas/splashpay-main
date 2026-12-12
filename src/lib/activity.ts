import type { OrderView } from "@/server/orders";
import type { DepositState } from "@/lib/deposits/status";

/** A wallet the user linked by signing (linked_wallets.kind, minus exchanges). */
export type LinkedWalletKind = "phantom" | "metamask" | "binance_web3";

export type ActivityItem =
  | { kind: "order"; at: string; order: OrderView }
  | {
      kind: "sent" | "received" | "cashout";
      at: string;
      id: string;
      who: string;
      symbol: string;
      decimals: number;
      amountBase: string;
      sen: string | null;
      txSig: string | null;
    }
  | {
      kind: "deposit";
      at: string;
      id: string;
      /** Last 4 of the sending wallet. */
      from: string | null;
      /** Where it came from, once known ("linked", "exchange:hata", ...). */
      source?: string | null;
      /** The kind of linked wallet it came from, when it did. */
      wallet?: LinkedWalletKind | null;
      symbol: string;
      decimals: number;
      amountBase: string;
      sen: string | null;
      txSig: string;
      state: DepositState;
    };

const WALLET_NAME: Record<LinkedWalletKind, string> = {
  phantom: "Phantom",
  metamask: "MetaMask",
  binance_web3: "Linked wallet",
};

export function isLinkedWalletKind(v: unknown): v is LinkedWalletKind {
  return v === "phantom" || v === "metamask" || v === "binance_web3";
}

/** Title for a deposit row: "From your Phantom", "From Hata", "From ··7Qm2", or "Deposit". */
export function depositTitle(d: { from: string | null; source?: string | null; wallet?: LinkedWalletKind | null }): string {
  if (d.wallet) return `From your ${WALLET_NAME[d.wallet]}`;
  if (d.source === "exchange:hata") return "From Hata";
  if (d.source === "exchange:blox") return "From BLOX";
  if (d.source === "splash_user") return d.from ? `From a Splashz user ··${d.from}` : "From a Splashz user";
  return d.from ? `From ··${d.from}` : "Deposit";
}

/** What GET /api/activity returns when the caller asks for no particular number. */
export const ACTIVITY_LIMIT_DEFAULT = 12;
/** And the most it will return however large a number is asked for. */
export const ACTIVITY_LIMIT_MAX = 60;

/**
 * The caller's `limit`, or the default.
 *
 * The number reaches three separate database queries, so it is clamped rather
 * than trusted: anything missing, fractional, negative or unparseable falls
 * back to the default, and anything huge is cut to the maximum. Each source
 * is capped at the same number, so a busy day of transfers cannot crowd every
 * cafe order out of the answer.
 */
export function clampActivityLimit(raw: string | null): number {
  if (raw === null) return ACTIVITY_LIMIT_DEFAULT;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) return ACTIVITY_LIMIT_DEFAULT;
  return Math.min(n, ACTIVITY_LIMIT_MAX);
}
