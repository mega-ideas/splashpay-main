import { decodeProof, verifyOwnerProof } from "@/lib/owner-auth";

// Who may read a café's orders feed (/api/shops/<slug>/feed). Checked before
// any feed work (reconciling orders, RPC calls), so a stranger costs nothing.

/** The owner proof from the request: the x-owner-proof header, else ?proof= (EventSource can't set headers). */
export function feedProofFrom(req: Request): string {
  return req.headers.get("x-owner-proof") ?? new URL(req.url).searchParams.get("proof") ?? "";
}

/**
 * True when the request may see the feed: the demo shop while judge mode is
 * on, or a fresh owner proof signed by the shop's settlement wallet.
 */
export function canSeeFeed(
  shop: { slug: string; isDemo: boolean; walletAddress: string | null },
  rawProof: string,
  judgeMode: boolean,
  now = Date.now(),
): boolean {
  if (shop.isDemo && judgeMode) return true;
  const proof = decodeProof(rawProof);
  return Boolean(proof && shop.walletAddress && verifyOwnerProof(proof, shop.slug, shop.walletAddress, now));
}
