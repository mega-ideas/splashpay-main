import { beforeAll, describe, expect, it, vi } from "vitest";
import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddressDecoder } from "@solana/kit";
import { encodeWalletProof, walletProofMessage, WALLET_PROOF_HEADER } from "@/lib/wallet-proof";

// The lasting sent receipt (GET /api/send/[transferId]) and recipient
// nicknames (POST/PATCH /api/contacts), against an in-memory Postgres
// (PGlite) with the real migrations.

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

const SKY = newWallet();
const AISYAH = newWallet();
const STRANGER = newWallet();
const SIG = "4".repeat(88);
const ID = `tx_${SIG}`;
const DEVNET_USDC = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";

beforeAll(async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const schema = await import("@/server/db/schema");
  const conn = drizzle(new PGlite(), { schema });
  await migrate(conn, { migrationsFolder: "drizzle" });
  db.current = conn;
  await conn.insert(schema.users).values([
    { id: "usr_sky", privyId: `wallet:${SKY.wallet}`, walletAddress: SKY.wallet, handle: "sky" },
    { id: "usr_aisyah", privyId: `wallet:${AISYAH.wallet}`, walletAddress: AISYAH.wallet, handle: "aisyah" },
  ]);
  await conn.insert(schema.transfers).values({
    id: ID,
    fromUser: SKY.wallet,
    toUser: AISYAH.wallet,
    mint: DEVNET_USDC,
    amountBase: 11_930_000n,
    txSig: SIG,
    via: "zeke",
    myrSen: 5000,
  });
});

describe("GET /api/send/[transferId]", () => {
  const get = async (id: string, headers: Record<string, string> = {}) => {
    const { GET } = await import("@/app/api/send/[transferId]/route");
    return GET(new Request(`http://localhost/api/send/${id}`, { headers }), { params: Promise.resolve({ transferId: id }) });
  };
  type Body = { receipt: Record<string, unknown>; private: Record<string, unknown> | null };

  it("without a proof: on-chain facts only, no handles", async () => {
    const r = await get(ID);
    expect(r.status).toBe(200);
    const body = (await r.json()) as Body;
    expect(body.private).toBeNull();
    expect(body.receipt).toMatchObject({ id: ID, txSig: SIG, from: SKY.wallet, to: AISYAH.wallet, symbol: "USDC", amountBase: "11930000", myrSen: "5000" });
    expect(JSON.stringify(body)).not.toMatch(/aisyah|sky|zeke/);
  });

  it("the sender sees handles and 'drafted by Zeke'; the receiver sees handles", async () => {
    const sender = (await (await get(ID, { [WALLET_PROOF_HEADER]: SKY.proof() })).json()) as Body;
    expect(sender.private).toEqual({ role: "sender", fromHandle: "sky", toHandle: "aisyah", via: "zeke" });
    const receiver = (await (await get(ID, { [WALLET_PROOF_HEADER]: AISYAH.proof() })).json()) as Body;
    expect(receiver.private).toMatchObject({ role: "receiver", fromHandle: "sky", toHandle: "aisyah" });
  });

  it("anyone else's proof gets the public part only; a bad proof is a 401", async () => {
    const other = (await (await get(ID, { [WALLET_PROOF_HEADER]: STRANGER.proof() })).json()) as Body;
    expect(other.private).toBeNull();
    expect((await get(ID, { [WALLET_PROOF_HEADER]: "junk" })).status).toBe(401);
  });

  it("unknown or malformed ids are a 404", async () => {
    expect((await get(`tx_${"3".repeat(88)}`)).status).toBe(404);
    expect((await get("ord_abc")).status).toBe(404);
  });
});

describe("recipient nicknames", () => {
  const call = async (method: "GET" | "POST" | "PATCH", body?: unknown, proof = SKY.proof()) => {
    const route = await import("@/app/api/contacts/route");
    const url = `http://localhost/api/contacts?wallet=${SKY.wallet}`;
    const req = new Request(url, {
      method,
      headers: { "content-type": "application/json", [WALLET_PROOF_HEADER]: proof },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return method === "GET" ? route.GET(req) : method === "POST" ? route.POST(req) : route.PATCH(req);
  };

  it("renaming someone not saved yet is a 404", async () => {
    const r = await call("PATCH", { address: AISYAH.wallet, nickname: "Kak Aisyah" });
    expect(r.status).toBe(404);
  });

  it("saves with a trimmed nickname and lists it with the proof", async () => {
    // Sky has sent to Aisyah before (the transfer above), so no first-time tick is needed.
    const r = await call("POST", { handle: "aisyah", nickname: "  Kak Aisyah " });
    expect(r.status).toBe(201);
    expect(((await r.json()) as { contact: unknown }).contact).toEqual({
      handle: "aisyah",
      address: AISYAH.wallet,
      nickname: "Kak Aisyah",
      saved: true,
      sentBefore: true,
    });
    const list = (await (await call("GET")).json()) as { items: Array<{ handle: string; nickname: string | null }> };
    expect(list.items).toEqual([expect.objectContaining({ handle: "aisyah", nickname: "Kak Aisyah" })]);
  });

  it("saving again without a nickname keeps it", async () => {
    const r = await call("POST", { handle: "aisyah" });
    expect(((await r.json()) as { contact: { nickname: string } }).contact.nickname).toBe("Kak Aisyah");
  });

  it("rename, then clear", async () => {
    const r = await call("PATCH", { address: AISYAH.wallet, nickname: "Aisyah (office)" });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ contact: { address: AISYAH.wallet, nickname: "Aisyah (office)" } });
    const cleared = await call("PATCH", { address: AISYAH.wallet, nickname: "" });
    expect(((await cleared.json()) as { contact: { nickname: unknown } }).contact.nickname).toBeNull();
  });

  it("too long or control characters: a 400 that says why", async () => {
    const long = await call("PATCH", { address: AISYAH.wallet, nickname: "x".repeat(41) });
    expect(long.status).toBe(400);
    expect(await long.json()).toEqual({ error: "Keep it to 40 characters." });
    const ctrl = await call("POST", { handle: "aisyah", nickname: "Mak‮" });
    expect(ctrl.status).toBe(400);
  });

  it("needs the proof", async () => {
    const route = await import("@/app/api/contacts/route");
    const r = await route.PATCH(new Request("http://localhost/api/contacts", { method: "PATCH", body: JSON.stringify({ address: AISYAH.wallet, nickname: "x" }) }));
    expect(r.status).toBe(401);
  });
});
