import type { OrderView } from "@/server/orders";
import type { DepositState } from "@/lib/deposits/status";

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
      symbol: string;
      decimals: number;
      amountBase: string;
      sen: string | null;
      txSig: string;
      state: DepositState;
    };
