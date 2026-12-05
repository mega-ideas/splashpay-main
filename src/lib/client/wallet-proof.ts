"use client";

import { useCallback } from "react";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import {
  WALLET_PROOF_HEADER,
  WALLET_PROOF_TTL_MS,
  decodeWalletProof,
  encodeWalletProof,
  walletProofMessage,
} from "@/lib/wallet-proof";

const key = (wallet: string) => `splash-proof:${wallet}`;

function bytesToBase64(b: Uint8Array): string {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
}

/** A cached proof for this wallet that's good for at least 10 more minutes. */
export function cachedWalletProof(wallet: string | null): string | null {
  if (!wallet || typeof window === "undefined") return null;
  const raw = sessionStorage.getItem(key(wallet));
  const p = decodeWalletProof(raw);
  if (!p || p.wallet !== wallet) return null;
  const age = Date.now() - Date.parse(p.issuedAt);
  return age >= 0 && age < WALLET_PROOF_TTL_MS - 10 * 60_000 ? raw : null;
}

/**
 * Returns a function that yields an x-wallet-proof value, asking the wallet
 * to sign the "this is my wallet" message only when there's no fresh one.
 */
export function useWalletProof() {
  const wallet = useSplashWallet();
  return useCallback(async (): Promise<string> => {
    if (!wallet.address) throw new Error("Sign in first.");
    const cached = cachedWalletProof(wallet.address);
    if (cached) return cached;
    const issuedAt = new Date().toISOString();
    const sig = await wallet.signMessage(new TextEncoder().encode(walletProofMessage(wallet.address, issuedAt)));
    const value = encodeWalletProof({ wallet: wallet.address, issuedAt, signature: bytesToBase64(sig) });
    sessionStorage.setItem(key(wallet.address), value);
    return value;
  }, [wallet]);
}

/** JSON request with the wallet proof header. Throws the server's message on error. */
export async function proofJson<T>(url: string, proof: string, body?: unknown): Promise<T> {
  const r = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", [WALLET_PROOF_HEADER]: proof },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) {
    if (r.status === 401) sessionStorage.removeItem(`splash-proof:${JSON.parse(atob(proof)).wallet}`);
    throw new Error(data.error ?? `Request failed (${r.status})`);
  }
  return data;
}

/**
 * After a send, ask the server to read it back from the chain until it's
 * confirmed (status other than "pending"), for about a minute.
 */
export async function pollRecord<T extends { status: string }>(post: () => Promise<T>): Promise<T | { status: "pending" }> {
  for (let n = 0; n < 30; n++) {
    try {
      const r = await post();
      if (r.status !== "pending") return r;
    } catch {
      /* transient: keep trying */
    }
    await new Promise((res) => setTimeout(res, n < 5 ? 1200 : 2500));
  }
  return { status: "pending" };
}
