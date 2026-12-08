"use client";

import { useCallback } from "react";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { publicConfig } from "@/lib/config";
import {
  FRESH_PROOF_MS,
  WALLET_PROOF_HEADER,
  WALLET_PROOF_TTL_MS,
  decodeWalletProof,
  encodeWalletProof,
  walletProofMessage,
} from "@/lib/wallet-proof";

// v2: the message names the site and network; older cached proofs no longer verify.
const key = (wallet: string) => `splashz-proof:v2:${wallet}`;

function bytesToBase64(b: Uint8Array): string {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
}

/**
 * A cached proof for this wallet that's good for at least 10 more minutes
 * (or, with `fresh`, signed in the last 9 minutes).
 */
export function cachedWalletProof(wallet: string | null, opts: { fresh?: boolean } = {}): string | null {
  if (!wallet || typeof window === "undefined") return null;
  const raw = sessionStorage.getItem(key(wallet));
  const p = decodeWalletProof(raw);
  if (!p || p.wallet !== wallet) return null;
  const age = Date.now() - Date.parse(p.issuedAt);
  const limit = opts.fresh ? FRESH_PROOF_MS - 60_000 : WALLET_PROOF_TTL_MS - 10 * 60_000;
  return age >= 0 && age < limit ? raw : null;
}

/**
 * Returns a function that yields an x-wallet-proof value, asking the wallet
 * to sign the "this is my wallet" message only when there's no fresh one.
 * Pass `{ fresh: true }` for payout-address changes and admin actions.
 */
export function useWalletProof() {
  const wallet = useSplashWallet();
  return useCallback(async (opts: { fresh?: boolean } = {}): Promise<string> => {
    if (!wallet.address) throw new Error("Sign in first.");
    const cached = cachedWalletProof(wallet.address, opts);
    if (cached) return cached;
    const issuedAt = new Date().toISOString();
    const sig = await wallet.signMessage(new TextEncoder().encode(walletProofMessage(wallet.address, issuedAt, window.location.host, publicConfig.cluster)));
    const value = encodeWalletProof({ wallet: wallet.address, issuedAt, signature: bytesToBase64(sig) });
    sessionStorage.setItem(key(wallet.address), value);
    return value;
  }, [wallet]);
}

/** JSON request with the wallet proof header. Throws the server's message on error. */
/** A failed API call: the server's message, plus its status and whole JSON body. */
export class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly data: Record<string, unknown>,
  ) {
    super(message);
  }
}

export async function proofJson<T>(url: string, proof: string, body?: unknown): Promise<T> {
  const r = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", [WALLET_PROOF_HEADER]: proof },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) {
    if (r.status === 401) sessionStorage.removeItem(key(decodeWalletProof(proof)?.wallet ?? ""));
    throw new RequestError(data.error ?? `Request failed (${r.status})`, r.status, data as Record<string, unknown>);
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
    } catch (e) {
      // A refusal (bad request, signed out, not found) won't fix itself:
      // stop and let the screen say so. Rate limits, server errors and
      // network drops are transient: keep trying.
      if (e instanceof RequestError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) throw e;
    }
    await new Promise((res) => setTimeout(res, n < 5 ? 1200 : 2500));
  }
  return { status: "pending" };
}

/** The x-wallet-proof header if this browser already has a fresh proof; never asks to sign. */
export function cachedProofHeaders(wallet: string | null): Record<string, string> {
  const proof = cachedWalletProof(wallet);
  return proof ? { [WALLET_PROOF_HEADER]: proof } : {};
}

/**
 * The approve sheet closed without signing: give the amount set aside for
 * this build back to today's limit. Best effort, and never asks to sign: with
 * no cached proof the hold simply runs out on its own after a few minutes.
 */
export function releaseHoldQuietly(wallet: string | null | undefined, holdId: string | null | undefined): void {
  if (!wallet || !holdId || typeof window === "undefined") return;
  const proof = cachedWalletProof(wallet);
  if (!proof) return;
  void fetch("/api/holds/release", {
    method: "POST",
    headers: { "content-type": "application/json", [WALLET_PROOF_HEADER]: proof },
    body: JSON.stringify({ id: holdId }),
    keepalive: true,
  }).catch(() => undefined);
}

/** Drop this browser's cached proof (the server refused it). */
export function forgetWalletProof(wallet: string | null | undefined): void {
  if (wallet && typeof window !== "undefined") sessionStorage.removeItem(key(wallet));
}
