import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddressDecoder } from "@solana/kit";

// Throwaway ed25519 keys made fresh for one test. They never hold money and
// never leave the test process: they only sign messages (a wallet proof, a
// "link this wallet" message), which can't move money.

export function throwawayWallet() {
  const secret = ed25519.utils.randomSecretKey();
  const address = getAddressDecoder().decode(ed25519.getPublicKey(secret)) as string;
  const sign = (message: Uint8Array) => Buffer.from(ed25519.sign(message, secret)).toString("base64");
  const signText = (text: string) => sign(new TextEncoder().encode(text));
  return { address, sign, signText };
}

/** The x-wallet-proof header value for a wallet (same format as the app). */
export function walletProof(w: ReturnType<typeof throwawayWallet>, issuedAt = new Date().toISOString()) {
  const message = `Splash Pay sign-in\nwallet: ${w.address}\nissued: ${issuedAt}\nThis signature proves this is your wallet. It can't move money.`;
  return Buffer.from(JSON.stringify({ wallet: w.address, issuedAt, signature: w.signText(message) })).toString("base64");
}
