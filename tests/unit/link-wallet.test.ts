import { describe, expect, it } from "vitest";
import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddressDecoder } from "@solana/kit";
import { LINK_CODE_RE, LINK_TTL_MS, checkLinkSignature, linkMessage, phantomBrowseLink } from "@/lib/link-wallet";

describe("link your wallet", () => {
  const key = ed25519.utils.randomSecretKey();
  const linked = getAddressDecoder().decode(ed25519.getPublicKey(key));
  const account = getAddressDecoder().decode(ed25519.getPublicKey(ed25519.utils.randomSecretKey()));
  const otherAccount = getAddressDecoder().decode(ed25519.getPublicKey(ed25519.utils.randomSecretKey()));
  const nonce = "Zm9vYmFyYmF6cXV4cXV1eHh5enp5MTIz";
  const now = Date.parse("2026-12-05T10:00:00Z");
  const issuedAt = new Date(now - 30_000).toISOString();
  const sign = (msg: string, k = key) => btoa(String.fromCharCode(...ed25519.sign(new TextEncoder().encode(msg), k)));
  const good = { address: linked, account, nonce, issuedAt, signature: sign(linkMessage({ address: linked, account, nonce, issuedAt })) };

  it("uses the spec's message, and says signing can't move money", () => {
    const m = linkMessage({ address: linked, account, nonce, issuedAt });
    expect(m.startsWith(`Link ${linked} to Splash account ${account} · nonce ${nonce} · ${issuedAt}`)).toBe(true);
    expect(m).toContain("can't move money");
  });

  it("accepts the wallet's own fresh signature", () => {
    expect(checkLinkSignature(good, now)).toEqual({ ok: true });
  });

  it("rejects a signature by a different wallet", () => {
    const sig = sign(linkMessage({ address: linked, account, nonce, issuedAt }), ed25519.utils.randomSecretKey());
    expect(checkLinkSignature({ ...good, signature: sig }, now).ok).toBe(false);
  });

  it("can't be replayed for another Splash account or another code", () => {
    expect(checkLinkSignature({ ...good, account: otherAccount }, now).ok).toBe(false);
    expect(checkLinkSignature({ ...good, nonce: nonce.replace("Z", "Y") }, now).ok).toBe(false);
  });

  it("rejects stale and future timestamps", () => {
    expect(checkLinkSignature(good, now + LINK_TTL_MS + 1).ok).toBe(false);
    const future = new Date(now + 5 * 60_000).toISOString();
    expect(checkLinkSignature({ ...good, issuedAt: future, signature: sign(linkMessage({ address: linked, account, nonce, issuedAt: future })) }, now).ok).toBe(false);
    expect(checkLinkSignature({ ...good, issuedAt: "yesterday" }, now).ok).toBe(false);
  });

  it("won't link the Splash wallet to itself", () => {
    const r = checkLinkSignature({ ...good, account: linked }, now);
    expect(!r.ok && r.reason).toMatch(/already/);
  });

  it("accepts the server's code format only", () => {
    expect(LINK_CODE_RE.test(nonce)).toBe(true);
    expect(LINK_CODE_RE.test("short")).toBe(false);
    expect(LINK_CODE_RE.test(`${nonce}/../x`)).toBe(false);
  });

  it("builds Phantom's browse deeplink with the page encoded", () => {
    const url = "https://splash.example/add/link?code=abc";
    expect(phantomBrowseLink(url, "https://splash.example")).toBe(
      "https://phantom.app/ul/browse/https%3A%2F%2Fsplash.example%2Fadd%2Flink%3Fcode%3Dabc?ref=https%3A%2F%2Fsplash.example",
    );
  });
});
