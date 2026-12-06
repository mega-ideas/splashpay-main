import { describe, expect, it } from "vitest";
import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddressDecoder } from "@solana/kit";
import {
  decodeWalletProof,
  encodeWalletProof,
  FRESH_PROOF_MS,
  verifyWalletProof,
  walletProofMessage,
  WALLET_PROOF_TTL_MS,
} from "@/lib/wallet-proof";

describe("wallet proof", () => {
  const secret = ed25519.utils.randomSecretKey();
  const wallet = getAddressDecoder().decode(ed25519.getPublicKey(secret));
  const other = getAddressDecoder().decode(ed25519.getPublicKey(ed25519.utils.randomSecretKey()));
  const now = Date.parse("2026-12-05T10:00:00Z");
  const issuedAt = new Date(now - 60_000).toISOString();
  const site = { domain: "splashz.xyz", network: "mainnet-beta", now };
  const sign = (msg: string) => btoa(String.fromCharCode(...ed25519.sign(new TextEncoder().encode(msg), secret)));
  const good = { wallet, issuedAt, signature: sign(walletProofMessage(wallet, issuedAt, site.domain, site.network)) };

  it("accepts a fresh signature from the wallet, through the header encoding", () => {
    expect(verifyWalletProof(decodeWalletProof(encodeWalletProof(good))!, site)).toBe(true);
  });

  it("rejects a proof claiming someone else's wallet", () => {
    expect(verifyWalletProof({ ...good, wallet: other }, site)).toBe(false);
  });

  it("rejects a proof signed for another site or another network", () => {
    expect(verifyWalletProof(good, { ...site, domain: "splashz-preview.vercel.app" })).toBe(false);
    expect(verifyWalletProof(good, { ...site, network: "devnet" })).toBe(false);
  });

  it("rejects an expired proof and one from the future", () => {
    expect(verifyWalletProof(good, { ...site, now: now + WALLET_PROOF_TTL_MS + 1 })).toBe(false);
    const future = new Date(now + 5 * 60_000).toISOString();
    expect(verifyWalletProof({ wallet, issuedAt: future, signature: sign(walletProofMessage(wallet, future, site.domain, site.network)) }, site)).toBe(false);
  });

  it("asks for a recent proof when told to (payout addresses, admin)", () => {
    const later = now + FRESH_PROOF_MS + 1;
    expect(verifyWalletProof(good, { ...site, now: later })).toBe(true);
    expect(verifyWalletProof(good, { ...site, now: later, maxAgeMs: FRESH_PROOF_MS })).toBe(false);
    expect(verifyWalletProof(good, { ...site, maxAgeMs: FRESH_PROOF_MS })).toBe(true);
    // A caller can't stretch a proof past the TTL.
    expect(verifyWalletProof(good, { ...site, now: now + WALLET_PROOF_TTL_MS + 1, maxAgeMs: 10 * WALLET_PROOF_TTL_MS })).toBe(false);
  });

  it("rejects a signature over a different timestamp", () => {
    expect(verifyWalletProof({ ...good, issuedAt: new Date(now).toISOString() }, site)).toBe(false);
  });

  it("decodes junk to null", () => {
    expect(decodeWalletProof("not base64!")).toBeNull();
    expect(decodeWalletProof(null)).toBeNull();
    expect(decodeWalletProof(btoa(JSON.stringify({ wallet: 1 })))).toBeNull();
  });

  it("names the site and network, and says the signature can't move money", () => {
    const msg = walletProofMessage(wallet, issuedAt, site.domain, site.network);
    expect(msg).toContain("domain: splashz.xyz");
    expect(msg).toContain("network: mainnet-beta");
    expect(msg).toContain("can't move money");
  });
});
