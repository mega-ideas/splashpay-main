import { beforeAll, describe, expect, it, vi } from "vitest";
import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddressDecoder } from "@solana/kit";
import { encodeWalletProof, walletProofMessage, WALLET_PROOF_HEADER } from "@/lib/wallet-proof";
import { DRAFT_TTL_MS } from "@/lib/zeke/draft";

// Open drafts come back after a reload (GET /api/zeke/drafts). Only the
// wallet that signed the request sees its own open, unexpired drafts. Runs
// against an in-memory Postgres (PGlite) with the real migrations.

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

const ALICE = newWallet();
const BOB = newWallet();
const NOBODY = newWallet();
const AISYAH = "H6s2A9QosWHnPxe2kPZV3Luop6YVqx3TNdYqzgR1n64U";

const intent = (expiresAt: number) => ({
  kind: "send",
  to: { handle: "aisyah", address: AISYAH },
  amountSen: "5000",
  note: null,
  source: "typed",
  saved: true,
  expiresAt: new Date(expiresAt).toISOString(),
});

beforeAll(async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const schema = await import("@/server/db/schema");
  const conn = drizzle(new PGlite(), { schema });
  await migrate(conn, { migrationsFolder: "drizzle" });
  db.current = conn;

  const { users, zekeDrafts } = schema;
  await conn.insert(users).values([
    { id: "usr_alice", privyId: `wallet:${ALICE.wallet}`, walletAddress: ALICE.wallet },
    { id: "usr_bob", privyId: `wallet:${BOB.wallet}`, walletAddress: BOB.wallet },
  ]);
  const now = Date.now();
  const at = (ms: number) => new Date(now + ms);
  await conn.insert(zekeDrafts).values([
    { id: "zd_alice_open_new", userId: "usr_alice", intentJson: intent(now + 9 * 60_000), status: "draft", createdAt: at(-60_000) },
    { id: "zd_alice_open_old", userId: "usr_alice", intentJson: intent(now + 5 * 60_000), status: "draft", createdAt: at(-300_000) },
    { id: "zd_alice_expired", userId: "usr_alice", intentJson: intent(now - 1_000), status: "draft", createdAt: at(-DRAFT_TTL_MS - 1_000) },
    { id: "zd_alice_sent", userId: "usr_alice", intentJson: intent(now + 9 * 60_000), status: "approved", createdAt: at(-30_000) },
    { id: "zd_alice_cancel", userId: "usr_alice", intentJson: intent(now + 9 * 60_000), status: "rejected", createdAt: at(-30_000) },
    { id: "zd_bob_open", userId: "usr_bob", intentJson: intent(now + 9 * 60_000), status: "draft", createdAt: at(-10_000) },
  ]);
});

describe("listOpenDrafts", () => {
  it("returns only the wallet's own open, unexpired drafts, oldest first", async () => {
    const { listOpenDrafts } = await import("@/server/zeke/drafts");
    const mine = await listOpenDrafts(ALICE.wallet);
    expect(mine.map((d) => d.id)).toEqual(["zd_alice_open_old", "zd_alice_open_new"]);
    expect(mine[0]).toMatchObject({ status: "draft", to: { handle: "aisyah", address: AISYAH }, amountSen: "5000" });
    expect((await listOpenDrafts(BOB.wallet)).map((d) => d.id)).toEqual(["zd_bob_open"]);
  });

  it("a wallet Splash hasn't seen has none, and no user row is made for it", async () => {
    const { listOpenDrafts } = await import("@/server/zeke/drafts");
    expect(await listOpenDrafts(NOBODY.wallet)).toEqual([]);
    const { users } = await import("@/server/db/schema");
    const { eq } = await import("drizzle-orm");
    const conn = db.current as { select: () => { from: (t: unknown) => { where: (w: unknown) => Promise<unknown[]> } } };
    expect(await conn.select().from(users).where(eq(users.walletAddress, NOBODY.wallet))).toEqual([]);
  });
});

describe("GET /api/zeke/drafts", () => {
  const get = async (headers: Record<string, string> = {}) => {
    const { GET } = await import("@/app/api/zeke/drafts/route");
    return GET(new Request("http://localhost/api/zeke/drafts", { headers }));
  };

  it("needs a wallet proof", async () => {
    expect((await get()).status).toBe(401);
    expect((await get({ [WALLET_PROOF_HEADER]: "junk" })).status).toBe(401);
  });

  it("a proof claiming someone else's wallet is refused", async () => {
    const forged = JSON.parse(atob(BOB.proof()));
    forged.wallet = ALICE.wallet;
    expect((await get({ [WALLET_PROOF_HEADER]: btoa(JSON.stringify(forged)) })).status).toBe(401);
  });

  it("lists the signer's own drafts only", async () => {
    const r = await get({ [WALLET_PROOF_HEADER]: ALICE.proof() });
    expect(r.status).toBe(200);
    const body = (await r.json()) as { items: Array<{ id: string }> };
    expect(body.items.map((d) => d.id)).toEqual(["zd_alice_open_old", "zd_alice_open_new"]);

    const bob = (await (await get({ [WALLET_PROOF_HEADER]: BOB.proof() })).json()) as { items: Array<{ id: string }> };
    expect(bob.items.map((d) => d.id)).toEqual(["zd_bob_open"]);
  });
});
