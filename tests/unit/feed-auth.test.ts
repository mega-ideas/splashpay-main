import { describe, expect, it } from "vitest";
import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddressDecoder } from "@solana/kit";
import { encodeProof, ownerMessage } from "@/lib/owner-auth";
import { canSeeFeed, feedProofFrom } from "@/server/feed-auth";

describe("orders feed access", () => {
  const secret = ed25519.utils.randomSecretKey();
  const wallet = getAddressDecoder().decode(ed25519.getPublicKey(secret));
  const issuedAt = new Date().toISOString();
  const sign = (msg: string) => btoa(String.fromCharCode(...ed25519.sign(new TextEncoder().encode(msg), secret)));
  const proof = encodeProof({ issuedAt, signature: sign(ownerMessage("kopi-corner", wallet, issuedAt)) });
  const shop = { slug: "kopi-corner", isDemo: false, walletAddress: wallet };

  it("lets the owner in with a fresh proof", () => {
    expect(canSeeFeed(shop, proof, false)).toBe(true);
  });

  it("refuses no proof, garbage, another shop's proof and an expired proof", () => {
    expect(canSeeFeed(shop, "", false)).toBe(false);
    expect(canSeeFeed(shop, "garbage", false)).toBe(false);
    expect(canSeeFeed({ ...shop, slug: "other-shop" }, proof, false)).toBe(false);
    expect(canSeeFeed(shop, proof, false, Date.now() + 13 * 3600_000)).toBe(false);
    expect(canSeeFeed({ ...shop, walletAddress: null }, proof, false)).toBe(false);
  });

  it("opens the demo shop only in judge mode", () => {
    expect(canSeeFeed({ ...shop, isDemo: true }, "", true)).toBe(true);
    expect(canSeeFeed({ ...shop, isDemo: true }, "", false)).toBe(false);
    expect(canSeeFeed(shop, "", true)).toBe(false);
  });

  it("reads the proof from the header first, then the query string", () => {
    const url = "https://splashz.test/api/shops/kopi-corner/feed";
    expect(feedProofFrom(new Request(url, { headers: { "x-owner-proof": "h" } }))).toBe("h");
    expect(feedProofFrom(new Request(`${url}?proof=q`))).toBe("q");
    expect(feedProofFrom(new Request(`${url}?proof=q`, { headers: { "x-owner-proof": "h" } }))).toBe("h");
    expect(feedProofFrom(new Request(url))).toBe("");
  });
});
