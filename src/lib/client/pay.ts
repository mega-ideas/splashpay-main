"use client";

import { postJson } from "@/lib/client/hooks";

export function base64ToBytes(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

export interface VerifyResponse {
  status: "paid" | "pending" | "rejected";
  message?: string;
  order: { id: string };
}

/**
 * After the wallet sends, ask the server to verify until paid. Confirmation
 * usually lands in a few seconds; we keep trying for about a minute, then
 * leave the order "Checking" (the receipt page keeps polling).
 */
export async function waitForPaid(orderId: string, signature: string, onTick?: (n: number) => void): Promise<VerifyResponse> {
  let last: VerifyResponse | null = null;
  for (let n = 0; n < 30; n++) {
    onTick?.(n);
    try {
      last = await postJson<VerifyResponse>(`/api/orders/${orderId}/verify`, { signature });
      if (last.status === "paid" || last.status === "rejected") return last;
    } catch {
      /* transient: keep trying */
    }
    await new Promise((r) => setTimeout(r, n < 5 ? 1200 : 2500));
  }
  return last ?? { status: "pending", order: { id: orderId } };
}
