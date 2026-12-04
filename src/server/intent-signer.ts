import "server-only";
import { ed25519 } from "@noble/curves/ed25519.js";
import { requireEnv } from "@/server/env";

// Signs payment intents. The seed comes from SPLASH_INTENT_SIGNER_SECRET
// (base64, 32 bytes). This key holds no funds and cannot move any: it only
// vouches for an order's amount and shop. It is never logged or returned.

let seed: Uint8Array | null = null;

function loadSeed(): Uint8Array {
  if (!seed) {
    const raw = Buffer.from(requireEnv("SPLASH_INTENT_SIGNER_SECRET"), "base64");
    if (raw.length !== 32) throw new Error("SPLASH_INTENT_SIGNER_SECRET must be 32 bytes, base64.");
    seed = new Uint8Array(raw);
  }
  return seed;
}

export function intentSignerPublicKey(): Uint8Array {
  return ed25519.getPublicKey(loadSeed());
}

export function signIntent(message: Uint8Array): { signature: Uint8Array; publicKey: Uint8Array } {
  const s = loadSeed();
  return { signature: ed25519.sign(message, s), publicKey: ed25519.getPublicKey(s) };
}
