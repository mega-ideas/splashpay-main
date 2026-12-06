"use client";

import { proofJson } from "@/lib/client/wallet-proof";

export function base64ToBytes(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

export interface VerifyResponse {
  status: "paid" | "pending" | "expired" | "rejected";
  message?: string;
  order: { id: string };
}

/**
 * After the wallet sends, ask the server to verify until paid. Confirmation
 * usually lands in a few seconds; we keep trying for about a minute, then
 * leave the order "Checking" (the receipt page keeps polling). `proof` is
 * the payer's wallet proof: only the payer may report the signature.
 */
export async function waitForPaid(orderId: string, signature: string, proof: string, onTick?: (n: number) => void): Promise<VerifyResponse> {
  let last: VerifyResponse | null = null;
  for (let n = 0; n < 30; n++) {
    onTick?.(n);
    try {
      last = await proofJson<VerifyResponse>(`/api/orders/${orderId}/verify`, proof, { signature });
      if (last.status !== "pending") return last;
    } catch {
      /* transient: keep trying */
    }
    await new Promise((r) => setTimeout(r, n < 5 ? 1200 : 2500));
  }
  return last ?? { status: "pending", order: { id: orderId } };
}

/** Wait until a signature is confirmed (or failed), via the server's RPC proxy. */
export async function waitForSignature(signature: string, timeoutMs = 60_000): Promise<"confirmed" | "failed" | "timeout"> {
  const until = Date.now() + timeoutMs;
  let n = 0;
  while (Date.now() < until) {
    try {
      const r = await fetch("/api/rpc", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getSignatureStatuses", params: [[signature], { searchTransactionHistory: false }] }),
      });
      const body = (await r.json()) as { result?: { value?: Array<{ err: unknown; confirmationStatus?: string } | null> } };
      const s = body.result?.value?.[0];
      if (s?.err) return "failed";
      if (s && (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized")) return "confirmed";
    } catch {
      /* keep trying */
    }
    await new Promise((res) => setTimeout(res, n++ < 5 ? 1000 : 2000));
  }
  return "timeout";
}
