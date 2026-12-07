import { isSafeImageUrl } from "@/lib/prefs";

// NFTs a user may put on the Splashz Card concept (D58). Pure helpers: the
// server route feeds them Helius DAS answers, and tests feed them fixtures.
//
// Only still images from verified collections, never spam, and only when the
// source file's size is known and at most CARD_NFT_MAX_MB (strict: an unknown
// size is hidden). We pass on the Helius CDN copy (`cdn_uri`) only: no names,
// descriptions or links.

export const CARD_NFT_DEFAULT_MAX_MB = 20;

/** The one shape the client sees. */
export interface CardNft {
  id: string;
  collectionName: string | null;
  cdnUri: string;
  mime: string;
}

/** The parts of a DAS asset we read. Everything is optional: DAS varies. */
export interface DasAsset {
  id?: unknown;
  interface?: unknown;
  burnt?: unknown;
  spam?: unknown;
  content?: {
    files?: Array<{ cdn_uri?: unknown; mime?: unknown; size?: unknown; file_size?: unknown }>;
  };
  grouping?: Array<{ group_key?: unknown; group_value?: unknown; verified?: unknown; collection_metadata?: { name?: unknown } }>;
  creators?: Array<{ verified?: unknown }>;
  ownership?: { owner?: unknown };
}

const BASE58_ID = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const FUNGIBLE = new Set(["FungibleToken", "FungibleAsset"]);

/** CARD_NFT_MAX_MB from the environment: a whole number from 1 to 100, else 20. */
export function cardNftMaxMb(raw: string | undefined): number {
  const n = raw && /^\d{1,3}$/.test(raw.trim()) ? Number(raw.trim()) : NaN;
  return n >= 1 && n <= 100 ? n : CARD_NFT_DEFAULT_MAX_MB;
}

function sizeBytes(file: { size?: unknown; file_size?: unknown }): number | null {
  for (const v of [file.size, file.file_size]) {
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) return v;
    if (typeof v === "string" && /^\d{1,12}$/.test(v)) return Number(v);
  }
  return null;
}

/** One DAS asset to a CardNft, or null when it mustn't be offered. */
export function toCardNft(asset: DasAsset, maxMb: number): CardNft | null {
  if (typeof asset.id !== "string" || !BASE58_ID.test(asset.id)) return null;
  if (typeof asset.interface === "string" && FUNGIBLE.has(asset.interface)) return null;
  if (asset.burnt === true || asset.spam === true) return null;

  // In a collection, with the collection not marked unverified, and a verified creator.
  const collection = asset.grouping?.find((g) => g.group_key === "collection" && typeof g.group_value === "string");
  if (!collection || collection.verified === false) return null;
  if (!asset.creators?.some((c) => c.verified === true)) return null;

  const file = asset.content?.files?.[0];
  if (!file) return null;
  const mime = typeof file.mime === "string" ? file.mime.toLowerCase() : "";
  // Still images only: the first frame of a GIF is fine, video and SVG aren't.
  if (!mime.startsWith("image/") || mime === "image/svg+xml") return null;
  if (typeof file.cdn_uri !== "string" || !isSafeImageUrl(file.cdn_uri)) return null;
  const size = sizeBytes(file);
  // Strict: the size must be known, and within the limit.
  if (size === null || size > maxMb * 1024 * 1024) return null;

  const name = collection.collection_metadata?.name;
  return {
    id: asset.id,
    collectionName: typeof name === "string" && name.trim() ? name.trim().slice(0, 64) : null,
    cdnUri: file.cdn_uri,
    mime,
  };
}

/** The NFTs from a getAssetsByOwner answer that may go on the card. */
export function cardNftsFrom(result: unknown, maxMb: number): CardNft[] {
  const items = (result as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  const out: CardNft[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const nft = toCardNft(item as DasAsset, maxMb);
    if (nft) out.push(nft);
  }
  return out;
}

/** The owner a getAsset answer names, or null. */
export function ownerOf(result: unknown): string | null {
  const owner = (result as DasAsset | null)?.ownership?.owner;
  return typeof owner === "string" ? owner : null;
}

export const NFT_LEFT_WALLET = "Your NFT left this wallet";
export const NFT_HINT = "Only NFTs in your wallet. If you move it, it leaves your card.";
