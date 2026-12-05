import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddressEncoder, type Address } from "@solana/kit";

// "This browser holds this wallet", without a server session secret. The
// embedded wallet signs a dated message once; requests that write data tied
// to a wallet (claiming a handle, saving an exchange address) carry it in the
// x-wallet-proof header. It can't move money: a message signature is not a
// transaction. Valid for 12 hours.

export const WALLET_PROOF_TTL_MS = 12 * 3600_000;
export const WALLET_PROOF_HEADER = "x-wallet-proof";

export function walletProofMessage(wallet: string, issuedAt: string): string {
  return `Splash Pay sign-in\nwallet: ${wallet}\nissued: ${issuedAt}\nThis signature proves this is your wallet. It can't move money.`;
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

/** Fresh (not older than the TTL, not from the future) and signed by `wallet`. */
export function verifyWalletProof(p: WalletProof, now = Date.now()): boolean {
  const t = Date.parse(p.issuedAt);
  if (!Number.isFinite(t) || t > now + 60_000 || now - t > WALLET_PROOF_TTL_MS) return false;
  return verifySignedMessage(p.wallet, walletProofMessage(p.wallet, p.issuedAt), p.signature);
}
