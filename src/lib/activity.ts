import type { OrderView } from "@/server/orders";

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
    };
