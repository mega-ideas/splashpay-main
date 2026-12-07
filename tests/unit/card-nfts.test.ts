import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddressDecoder } from "@solana/kit";
import { encodeWalletProof, walletProofMessage, WALLET_PROOF_HEADER } from "@/lib/wallet-proof";
import { cardNftMaxMb, cardNftsFrom, ownerOf, toCardNft, type DasAsset } from "@/lib/card-nfts";

// "Design your card" NFTs (D58): which wallet NFTs may go on the card, and
// the route that asks Helius DAS (mocked here) and re-checks ownership.

// Base58 has no 0, so digits 0 become z.
const ID = (n: number) => `Asset${String(n).replace(/0/g, "z")}`.padEnd(40, "1");
const MB = 1024 * 1024;

function asset(n: number, over: Partial<DasAsset> = {}): DasAsset {
  return {
    id: ID(n),
    interface: "V1_NFT",
    content: { files: [{ cdn_uri: `https://cdn.helius-rpc.com/cdn-cgi/image/img/${n}.png`, mime: "image/png", size: 2 * MB }] },
    grouping: [{ group_key: "collection", group_value: "Coll1111111111111111111111111111111", verified: true, collection_metadata: { name: "Kopi Cats" } }],
    creators: [{ verified: true }],
    ...over,
  };
}

describe("toCardNft", () => {
  it("keeps a still image from a verified collection, with the CDN link and collection name only", () => {
    expect(toCardNft(asset(1), 20)).toEqual({ id: ID(1), collectionName: "Kopi Cats", cdnUri: "https://cdn.helius-rpc.com/cdn-cgi/image/img/1.png", mime: "image/png" });
  });

  it("hides spam, burnt, unverified, collection-less, non-image, SVG, over-size, unknown-size and non-https items", () => {
    const hidden: DasAsset[] = [
      asset(2, { spam: true }),
      asset(3, { burnt: true }),
      asset(4, { creators: [{ verified: false }] }),
      asset(5, { creators: [] }),
      asset(6, { grouping: [] }),
      asset(7, { grouping: [{ group_key: "collection", group_value: "Coll1111111111111111111111111111111", verified: false }] }),
      asset(8, { content: { files: [{ cdn_uri: "https://cdn.helius-rpc.com/cdn-cgi/image/v.mp4", mime: "video/mp4" }] } }),
      asset(9, { content: { files: [{ cdn_uri: "https://cdn.helius-rpc.com/cdn-cgi/image/a.svg", mime: "image/svg+xml" }] } }),
      asset(10, { content: { files: [{ cdn_uri: "https://cdn.helius-rpc.com/cdn-cgi/image/big.png", mime: "image/png", size: 21 * MB }] } }),
      // Strict size rule: no size, or one we can't read, means hidden.
      asset(19, { content: { files: [{ cdn_uri: "https://cdn.helius-rpc.com/cdn-cgi/image/nosize.png", mime: "image/png" }] } }),
      asset(20, { content: { files: [{ cdn_uri: "https://cdn.helius-rpc.com/cdn-cgi/image/junk.png", mime: "image/png", size: "big" }] } }),
      asset(21, { content: { files: [{ cdn_uri: "https://cdn.helius-rpc.com/cdn-cgi/image/neg.png", mime: "image/png", size: -1 }] } }),
      asset(11, { content: { files: [{ cdn_uri: "http://cdn.helius-rpc.com/cdn-cgi/image/x.png", mime: "image/png" }] } }),
      asset(12, { content: { files: [] } }),
      asset(13, { interface: "FungibleToken" }),
      asset(14, { id: "not an id" }),
    ];
    for (const a of hidden) expect(toCardNft(a, 20), String(a.id)).toBeNull();
  });

  it("keeps a file of known size up to exactly the limit, from size or file_size", () => {
    expect(toCardNft(asset(15, { content: { files: [{ cdn_uri: "https://cdn.helius-rpc.com/cdn-cgi/image/ok.png", mime: "image/png", size: 20 * MB }] } }), 20)).not.toBeNull();
    expect(toCardNft(asset(16, { content: { files: [{ cdn_uri: "https://cdn.helius-rpc.com/cdn-cgi/image/fs.png", mime: "image/png", file_size: String(3 * MB) }] } }), 20)).not.toBeNull();
    // 50 MB is one setting away (CARD_NFT_MAX_MB).
    expect(toCardNft(asset(17, { content: { files: [{ cdn_uri: "https://cdn.helius-rpc.com/cdn-cgi/image/b.png", mime: "image/png", size: 30 * MB }] } }), 50)).not.toBeNull();
  });

  it("never passes on names, descriptions or links", () => {
    const withText = asset(18, { content: { files: [{ cdn_uri: "https://cdn.helius-rpc.com/cdn-cgi/image/t.png", mime: "image/png", size: MB }] } }) as DasAsset & Record<string, unknown>;
    (withText.content as Record<string, unknown>).metadata = { name: "Buy now at scam.example", description: "click", external_url: "https://scam.example" };
    expect(Object.keys(toCardNft(withText, 20)!).sort()).toEqual(["cdnUri", "collectionName", "id", "mime"]);
  });
});

describe("cardNftMaxMb, cardNftsFrom, ownerOf", () => {
  it("reads CARD_NFT_MAX_MB with a default of 20", () => {
    expect(cardNftMaxMb(undefined)).toBe(20);
    expect(cardNftMaxMb("")).toBe(20);
    expect(cardNftMaxMb("50")).toBe(50);
    expect(cardNftMaxMb("0")).toBe(20);
    expect(cardNftMaxMb("1e9")).toBe(20);
  });

  it("filters a getAssetsByOwner page and survives junk", () => {
    expect(cardNftsFrom({ items: [asset(1), asset(2, { spam: true }), null, 7] }, 20).map((n) => n.id)).toEqual([ID(1)]);
    expect(cardNftsFrom(null, 20)).toEqual([]);
    expect(cardNftsFrom({ items: "nope" }, 20)).toEqual([]);
  });

  it("reads the owner of a getAsset answer", () => {
    expect(ownerOf({ ownership: { owner: "Owner111" } })).toBe("Owner111");
    expect(ownerOf({})).toBeNull();
  });
});

// The route, against an in-memory Postgres and a mocked DAS.

const db = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/server/db", async () => {
  const schema = await import("@/server/db/schema");
  return { getDb: async () => db.current, schema };
});

function newWallet() {
  const secret = ed25519.utils.randomSecretKey();
  const wallet = getAddressDecoder().decode(ed25519.getPublicKey(secret));
  const proof = () => {
    const issuedAt = new Date(Date.now() - 1_000).toISOString();
    const sig = ed25519.sign(new TextEncoder().encode(walletProofMessage(wallet, issuedAt, "localhost", "devnet")), secret);
    return encodeWalletProof({ wallet, issuedAt, signature: btoa(String.fromCharCode(...sig)) });
  };
  return { wallet, proof };
}

function req(path: string, w?: ReturnType<typeof newWallet>) {
  return new Request(`http://localhost${path}`, { headers: w ? { [WALLET_PROOF_HEADER]: w.proof(), host: "localhost" } : { host: "localhost" } });
}

function dasAnswers(answer: (method: string, params: Record<string, unknown>) => unknown) {
  const calls: Array<{ method: string; params: Record<string, unknown> }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { method: string; params: Record<string, unknown> };
      calls.push(body);
      const result = answer(body.method, body.params);
      if (result instanceof Response) return result;
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: "x", result }), { status: 200 });
    }),
  );
  return calls;
}

beforeAll(async () => {
  process.env.HELIUS_RPC_URL = "https://rpc.example.test/?api-key=test";
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const schema = await import("@/server/db/schema");
  const conn = drizzle(new PGlite(), { schema });
  await migrate(conn, { migrationsFolder: "drizzle" });
  db.current = conn;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GET /api/card/nfts", () => {
  it("needs a wallet proof", async () => {
    const { GET } = await import("@/app/api/card/nfts/route");
    expect((await GET(req("/api/card/nfts"))).status).toBe(401);
  });

  it("asks DAS for the proven wallet's NFTs (50, no fungibles) and returns only the allowed ones", async () => {
    const w = newWallet();
    const calls = dasAnswers(() => ({ items: [asset(1), asset(2, { spam: true }), asset(4, { creators: [{ verified: false }] }), asset(8, { content: { files: [{ cdn_uri: "https://cdn.helius-rpc.com/cdn-cgi/image/v.mp4", mime: "video/mp4" }] } })] }));
    const { GET } = await import("@/app/api/card/nfts/route");
    const res = await GET(req("/api/card/nfts", w));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ nfts: [{ id: ID(1), collectionName: "Kopi Cats", cdnUri: "https://cdn.helius-rpc.com/cdn-cgi/image/img/1.png", mime: "image/png" }] });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.method).toBe("getAssetsByOwner");
    expect(calls[0]!.params).toMatchObject({ ownerAddress: w.wallet, page: 1, limit: 50, displayOptions: { showFungible: false } });
  });

  it("answers 503 with a reason when DAS fails or times out", async () => {
    const w = newWallet();
    dasAnswers(() => new Response("nope", { status: 502 }));
    const { GET } = await import("@/app/api/card/nfts/route");
    const res = await GET(req("/api/card/nfts", w));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/NFT service/);

    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new DOMException("timed out", "TimeoutError"))));
    const again = await GET(req("/api/card/nfts", w));
    expect(again.status).toBe(503);
    expect(JSON.stringify(await again.json())).not.toContain("api-key");
  });

  it("re-checks the saved NFT: kept while owned (cached), cleared once it leaves the wallet", async () => {
    const w = newWallet();
    const { PATCH } = await import("@/app/api/me/prefs/route");
    const save = new Request("http://localhost/api/me/prefs", {
      method: "PATCH",
      headers: { [WALLET_PROOF_HEADER]: w.proof(), host: "localhost", "content-type": "application/json" },
      body: JSON.stringify({ cardColor: "electric", cardNftAssetId: ID(1), cardNftImageUrl: "https://cdn.helius-rpc.com/cdn-cgi/image/img/1.png", cardWaitlist: true }),
    });
    expect((await PATCH(save)).status).toBe(200);

    const { GET } = await import("@/app/api/card/nfts/route");
    let owner: string = w.wallet;
    const calls = dasAnswers((method) => (method === "getAsset" ? { id: ID(1), ownership: { owner } } : null));
    expect(await (await GET(req("/api/card/nfts?check=1", w))).json()).toEqual({ nft: { id: ID(1), imageUrl: "https://cdn.helius-rpc.com/cdn-cgi/image/img/1.png" }, left: false });
    // Cached for 10 minutes: no second DAS call.
    owner = "Somebody1111111111111111111111111111111111";
    await GET(req("/api/card/nfts?check=1", w));
    expect(calls).toHaveLength(1);

    // After the cache, the new owner shows: the NFT is cleared, the colour stays.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 11 * 60_000);
    try {
      expect(await (await GET(req("/api/card/nfts?check=1", w))).json()).toEqual({ nft: null, left: true });
    } finally {
      vi.useRealTimers();
    }
    const { GET: prefs } = await import("@/app/api/me/prefs/route");
    const after = await (await prefs(req("/api/me/prefs", w))).json();
    expect(after).toMatchObject({ cardColor: "electric", cardNftAssetId: null, cardNftImageUrl: null });
    expect(after.cardWaitlistAt).not.toBeNull();
  });

  it("with nothing saved, the check doesn't call DAS", async () => {
    const w = newWallet();
    const calls = dasAnswers(() => null);
    const { GET } = await import("@/app/api/card/nfts/route");
    expect(await (await GET(req("/api/card/nfts?check=1", w))).json()).toEqual({ nft: null, left: false });
    expect(calls).toHaveLength(0);
  });
});
