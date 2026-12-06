import { and, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { userPrefs } from "@/server/db/schema";
import { serverEnv, MissingEnvError } from "@/server/env";
import { ApiError } from "@/server/errors";
import { handle, json } from "@/server/http";
import { ensureUser, requireWallet } from "@/server/wallet-auth";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { cardNftMaxMb, cardNftsFrom, ownerOf } from "@/lib/card-nfts";

// NFTs for "Design your card" (D58). Wallet proof required. Reads only: the
// server asks Helius DAS which NFTs the proven wallet holds and passes on the
// Helius CDN image link. It never fetches the images and never moves anything.
//
//   GET /api/card/nfts          the wallet's NFTs that may go on the card
//   GET /api/card/nfts?check=1  is the saved NFT still in this wallet? If not,
//                               it's cleared from the saved design.

const TIMEOUT_MS = 4_000;
const CHECK_TTL_MS = 10 * 60_000;

/** Ownership answers, per wallet and asset, for 10 minutes. */
const checked = new Map<string, { owned: boolean; at: number }>();

async function das(method: string, params: Record<string, unknown>): Promise<unknown> {
  const url = serverEnv().HELIUS_RPC_URL;
  if (!url) throw new MissingEnvError("HELIUS_RPC_URL");
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: "splashz-card", method, params }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(503, "Couldn't reach the NFT service. Try again.");
  }
  if (!res.ok) throw new ApiError(503, "The NFT service didn't answer. Try again.");
  const body = (await res.json().catch(() => null)) as { result?: unknown; error?: unknown } | null;
  if (!body || body.error || body.result === undefined) throw new ApiError(503, "The NFT service didn't answer. Try again.");
  return body.result;
}

async function list(wallet: string) {
  const result = await das("getAssetsByOwner", {
    ownerAddress: wallet,
    page: 1,
    limit: 50,
    displayOptions: { showFungible: false, showCollectionMetadata: true },
  });
  return json({ nfts: cardNftsFrom(result, cardNftMaxMb(process.env.CARD_NFT_MAX_MB)) });
}

async function check(wallet: string) {
  const user = await ensureUser(wallet);
  const db = await getDb();
  const rows = await db.select().from(userPrefs).where(eq(userPrefs.userId, user.id)).limit(1);
  const id = rows[0]?.cardNftAssetId ?? null;
  const imageUrl = rows[0]?.cardNftImageUrl ?? null;
  if (!id || !imageUrl) return json({ nft: null, left: false });

  const key = `${wallet}:${id}`;
  const hit = checked.get(key);
  let owned: boolean;
  if (hit && Date.now() - hit.at < CHECK_TTL_MS) owned = hit.owned;
  else {
    owned = ownerOf(await das("getAsset", { id })) === wallet;
    checked.set(key, { owned, at: Date.now() });
  }
  if (owned) return json({ nft: { id, imageUrl }, left: false });

  // Gone from this wallet: clear it, but only if it's still the saved one.
  await db
    .update(userPrefs)
    .set({ cardNftAssetId: null, cardNftImageUrl: null, cardNftCheckedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(userPrefs.userId, user.id), eq(userPrefs.cardNftAssetId, id)));
  return json({ nft: null, left: true });
}

export async function GET(req: Request) {
  try {
    const wallet = requireWallet(req);
    rateLimit("read", `${clientKey(req)}:${wallet}:card-nfts`);
    return new URL(req.url).searchParams.get("check") ? await check(wallet) : await list(wallet);
  } catch (e) {
    return handle(e);
  }
}
