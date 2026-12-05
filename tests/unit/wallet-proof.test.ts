import { describe, expect, it } from "vitest";
import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddressDecoder } from "@solana/kit";
import { decodeWalletProof, encodeWalletProof, verifyWalletProof, walletProofMessage, WALLET_PROOF_TTL_MS } from "@/lib/wallet-proof";

describe("wallet proof", () => {
  const secret = ed25519.utils.randomSecretKey();
  const wallet = getAddressDecoder().decode(ed25519.getPublicKey(secret));
  const other = getAddressDecoder().decode(ed25519.getPublicKey(ed25519.utils.randomSecretKey()));
  const now = Date.parse("2026-12-05T10:00:00Z");
  const issuedAt = new Date(now - 60_000).toISOString();
  const sign = (msg: string) => btoa(String.fromCharCode(...ed25519.sign(new TextEncoder().encode(msg), secret)));
  const good = { wallet, issuedAt, signature: sign(walletProofMessage(wallet, issuedAt)) };

  it("accepts a fresh signature from the wallet, through the header encoding", () => {
    expect(verifyWalletProof(decodeWalletProof(encodeWalletProof(good))!, now)).toBe(true);
  });

  it("rejects a proof claiming someone else's wallet", () => {
    expect(verifyWalletProof({ ...good, wallet: other }, now)).toBe(false);
  });

  it("rejects an expired proof and one from the future", () => {
    expect(verifyWalletProof(good, now + WALLET_PROOF_TTL_MS + 1)).toBe(false);
    const future = new Date(now + 5 * 60_000).toISOString();
    expect(verifyWalletProof({ wallet, issuedAt: future, signature: sign(walletProofMessage(wallet, future)) }, now)).toBe(false);
  });

  it("rejects a signature over a different timestamp", () => {
    expect(verifyWalletProof({ ...good, issuedAt: new Date(now).toISOString() }, now)).toBe(false);
  });

  it("decodes junk to null", () => {
    expect(decodeWalletProof("not base64!")).toBeNull();
    expect(decodeWalletProof(null)).toBeNull();
    expect(decodeWalletProof(btoa(JSON.stringify({ wallet: 1 })))).toBeNull();
  });

  it("says the signature can't move money", () => {
    expect(walletProofMessage(wallet, issuedAt)).toContain("can't move money");
  });
});
