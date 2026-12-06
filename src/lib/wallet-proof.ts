import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddressEncoder, type Address } from "@solana/kit";

// "This browser holds this wallet", without a server session secret. The
// embedded wallet signs a dated message once; requests that write data tied
// to a wallet (claiming a handle, saving an exchange address, building a
// payment) carry it in the x-wallet-proof header. It can't move money: a
// message signature is not a transaction.
//
// The message names the site and the Solana network, so a proof signed for
// one deployment (say devnet, or another site) doesn't work on another. It's
// good for 4 hours; changing where money is paid out, and admin actions, need
// one signed in the last 10 minutes.

export const WALLET_PROOF_TTL_MS = 4 * 3600_000;
/** How recent a proof must be for payout-address changes and admin actions. */
export const FRESH_PROOF_MS = 10 * 60_000;
export const WALLET_PROOF_HEADER = "x-wallet-proof";

export function walletProofMessage(wallet: string, issuedAt: string, domain: string, network: string): string {
  return `Splashz sign-in\ndomain: ${domain}\nnetwork: ${network}\nwallet: ${wallet}\nissued: ${issuedAt}\nThis signature proves this is your wallet. It can't move money.`;
}

export interface WalletProof {
  wallet: string;
  issuedAt: string;
  signature: string; // base64
}

export function encodeWalletProof(p: WalletProof): string {
  return btoa(JSON.stringify(p));
}

export function decodeWalletProof(s: string | null | undefined): WalletProof | null {
  if (!s || s.length > 1024) return null;
  try {
    const p = JSON.parse(atob(s)) as WalletProof;
    return typeof p.wallet === "string" && typeof p.issuedAt === "string" && typeof p.signature === "string" ? p : null;
  } catch {
    return null;
  }
}

/** Ed25519 check of a UTF-8 message against a Solana address. */
export function verifySignedMessage(wallet: string, message: string, signatureB64: string): boolean {
  try {
    const sig = Uint8Array.from(atob(signatureB64), (c) => c.charCodeAt(0));
    if (sig.length !== 64) return false;
    const pub = getAddressEncoder().encode(wallet as Address) as Uint8Array;
    return ed25519.verify(sig, new TextEncoder().encode(message), pub);
  } catch {
    return false;
  }
}

/**
 * Signed by `wallet` for this site and network, not from the future, and not
 * older than `maxAgeMs` (the TTL unless a fresher proof is required).
 */
export function verifyWalletProof(
  p: WalletProof,
  expect: { domain: string; network: string; now?: number; maxAgeMs?: number },
): boolean {
  const now = expect.now ?? Date.now();
  const t = Date.parse(p.issuedAt);
  const maxAge = Math.min(expect.maxAgeMs ?? WALLET_PROOF_TTL_MS, WALLET_PROOF_TTL_MS);
  if (!Number.isFinite(t) || t > now + 60_000 || now - t > maxAge) return false;
  return verifySignedMessage(p.wallet, walletProofMessage(p.wallet, p.issuedAt, expect.domain, expect.network), p.signature);
}
