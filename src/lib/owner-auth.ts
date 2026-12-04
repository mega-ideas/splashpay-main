import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddressEncoder, type Address } from "@solana/kit";

// Owner view (spec 5.2: owner only) without a server session secret: the café
// signs a dated message with the wallet that receives its takings, and every
// feed request carries that signature. Valid for 12 hours.

export const OWNER_PROOF_TTL_MS = 12 * 3600_000;

export function ownerMessage(slug: string, wallet: string, issuedAt: string): string {
  return `Splash Pay owner view\nshop: ${slug}\nwallet: ${wallet}\nissued: ${issuedAt}\nThis signature only opens the orders screen. It can't move money.`;
}

export interface OwnerProof {
  issuedAt: string;
  signature: string; // base64
}

export function encodeProof(p: OwnerProof): string {
  return btoa(JSON.stringify(p));
}

export function decodeProof(s: string): OwnerProof | null {
  try {
    const p = JSON.parse(atob(s)) as OwnerProof;
    return typeof p.issuedAt === "string" && typeof p.signature === "string" ? p : null;
  } catch {
    return null;
  }
}

export function verifyOwnerProof(proof: OwnerProof, slug: string, wallet: string, now = Date.now()): boolean {
  const t = Date.parse(proof.issuedAt);
  if (!Number.isFinite(t) || t > now + 60_000 || now - t > OWNER_PROOF_TTL_MS) return false;
  try {
    const sig = Uint8Array.from(atob(proof.signature), (c) => c.charCodeAt(0));
    const pub = getAddressEncoder().encode(wallet as Address) as Uint8Array;
    return ed25519.verify(sig, new TextEncoder().encode(ownerMessage(slug, wallet, proof.issuedAt)), pub);
  } catch {
    return false;
  }
}
