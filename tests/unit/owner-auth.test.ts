import { describe, expect, it } from "vitest";
import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddressDecoder } from "@solana/kit";
import { decodeProof, encodeProof, ownerMessage, verifyOwnerProof } from "@/lib/owner-auth";

describe("owner proof", () => {
  const secret = ed25519.utils.randomSecretKey();
  const wallet = getAddressDecoder().decode(ed25519.getPublicKey(secret));
  const issuedAt = new Date().toISOString();
  const sign = (msg: string) =>
    btoa(String.fromCharCode(...ed25519.sign(new TextEncoder().encode(msg), secret)));

  it("accepts the shop wallet's signature", () => {
    const proof = { issuedAt, signature: sign(ownerMessage("kopi-corner", wallet, issuedAt)) };
    expect(verifyOwnerProof(decodeProof(encodeProof(proof))!, "kopi-corner", wallet)).toBe(true);
  });

  it("rejects another shop, another wallet, and old proofs", () => {
    const proof = { issuedAt, signature: sign(ownerMessage("kopi-corner", wallet, issuedAt)) };
    expect(verifyOwnerProof(proof, "other-shop", wallet)).toBe(false);
    const other = getAddressDecoder().decode(ed25519.getPublicKey(ed25519.utils.randomSecretKey()));
    expect(verifyOwnerProof(proof, "kopi-corner", other)).toBe(false);
    expect(verifyOwnerProof(proof, "kopi-corner", wallet, Date.now() + 13 * 3600_000)).toBe(false);
  });

  it("rejects garbage", () => {
    expect(decodeProof("not base64 json")).toBeNull();
    expect(verifyOwnerProof({ issuedAt: "x", signature: "y" }, "kopi-corner", wallet)).toBe(false);
  });
});
