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
  binance_web3: "Binance Web3 Wallet",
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
