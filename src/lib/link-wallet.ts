import { verifySignedMessage } from "@/lib/wallet-proof";

// Link your own wallet (spec 5.3, D19): a Sign-In-With-Solana style message
// signed by the wallet being linked. The nonce is a one-time code the server
// issued to the Splash account, so the signature can't be replayed for
// another account or reused. A signed message can't move money.

export const LINK_TTL_MS = 10 * 60_000;
export const LINK_CODE_RE = /^[A-Za-z0-9_-]{22,64}$/;

export type LinkableWallet = "phantom" | "metamask" | "binance_web3";

export function linkMessage(p: { address: string; account: string; nonce: string; issuedAt: string }): string {
  return `Link ${p.address} to Splash account ${p.account} · nonce ${p.nonce} · ${p.issuedAt}\nSigning proves this wallet is yours. It can't move money.`;
}

export type LinkCheck = { ok: true } | { ok: false; reason: string };

export function checkLinkSignature(
  p: { address: string; account: string; nonce: string; issuedAt: string; signature: string },
  now = Date.now(),
): LinkCheck {
  if (p.address === p.account) return { ok: false, reason: "That's your Splashz wallet already. Link a different wallet." };
  const t = Date.parse(p.issuedAt);
  if (!Number.isFinite(t) || t > now + 60_000 || now - t > LINK_TTL_MS) return { ok: false, reason: "That signature is too old. Try linking again." };
  if (!verifySignedMessage(p.address, linkMessage(p), p.signature)) return { ok: false, reason: "The signature doesn't match that wallet." };
  return { ok: true };
}

/** Opens a page inside Phantom's in-app browser (Phantom's documented "browse" deeplink). */
export function phantomBrowseLink(url: string, origin: string): string {
  return `https://phantom.app/ul/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(origin)}`;
}
