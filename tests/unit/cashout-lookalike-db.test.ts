import { beforeAll, describe, expect, it, vi } from "vitest";
import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddressDecoder } from "@solana/kit";
import { encodeWalletProof, walletProofMessage, WALLET_PROOF_HEADER } from "@/lib/wallet-proof";

// Saving a Cash out address that imitates one the wallet already uses (its
// own address, a saved exchange address, a contact) is refused until the
// user confirms. In-memory Postgres (PGlite) with the real migrations; the
// RPC check that the address can receive the token is stubbed.

const db = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/server/db", async () => {
  const schema = await import("@/server/db/schema");
  return { getDb: async () => db.current, schema };
});
vi.mock("@/lib/config", async (importOriginal) => {
  const m = await importOriginal<typeof import("@/lib/config")>();
  return { ...m, publicConfig: { ...m.publicConfig, cluster: "mainnet-beta" } };
});
vi.mock("@/server/transfer", async (importOriginal) => {
  const m = await importOriginal<typeof import("@/server/transfer")>();
  return { ...m, resolveDestination: vi.fn(async () => ({})) };
});

function newWallet() {
  const secret = ed25519.utils.randomSecretKey();
  const wallet = getAddressDecoder().decode(ed25519.getPublicKey(secret));
  const proof = () => {
    const issuedAt = new Date(Date.now() - 1_000).toISOString();
    const sig = ed25519.sign(new TextEncoder().encode(walletProofMessage(wallet, issuedAt, "localhost", "mainnet-beta")), secret);
    return encodeWalletProof({ wallet, issuedAt, signature: btoa(String.fromCharCode(...sig)) });
  };
  return { wallet: wallet as string, proof };
}

/** Keep `start` and `end` characters of `addr` and swap the middle: a poisoning fake. */
const fake = (addr: string, start: number, end: number) =>
  addr.slice(0, start) + "z".repeat(addr.length - start - end) + addr.slice(addr.length - end);

const SKY = newWallet();
const AISYAH = newWallet();
const HATA = "H6s2A9QosWHnPxe2kPZV3Luop6YVqx3TNdYqzgR1n64U";
const BLOX = "GJfHjE4qit2XcXzza8AUsmPS6n7bhW6H2MSsBW8T2cEj";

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
  // Sky has paid Aisyah before, so she's a known contact.
  await conn.insert(schema.transfers).values({
    id: `tx_${"5".repeat(88)}`,
    fromUser: SKY.wallet,
    toUser: AISYAH.wallet,
    mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    amountBase: 5_000_000n,
    txSig: "5".repeat(88),
    via: "send",
    myrSen: 2000,
  });
});

describe("saving a Cash out address", () => {
  it("saves a first address with no warning", async () => {
    const { saveAccount } = await import("@/server/cashout");
    const a = await saveAccount(SKY.wallet, { exchange: "hata", address: HATA });
    expect(a.address).toBe(HATA);
  });

  it("refuses a lookalike of a saved exchange address until confirmed", async () => {
    const { saveAccount } = await import("@/server/cashout");
    const poison = fake(HATA, 0, 4);
    await expect(saveAccount(SKY.wallet, { exchange: "blox", address: poison, memo: "123" })).rejects.toMatchObject({
      status: 409,
      extra: { lookalike: { address: HATA, label: "your saved Hata address" } },
    });
    const a = await saveAccount(SKY.wallet, { exchange: "blox", address: poison, memo: "123", acknowledged: true });
    expect(a.address).toBe(poison);
  });

  it("refuses a lookalike of a contact", async () => {
    const { saveAccount } = await import("@/server/cashout");
    await expect(saveAccount(SKY.wallet, { exchange: "hata", address: fake(AISYAH.wallet, 4, 4) })).rejects.toMatchObject({
      status: 409,
      extra: { lookalike: { address: AISYAH.wallet, label: "@aisyah" } },
    });
  });

  it("refuses a lookalike of the user's own wallet", async () => {
    const { saveAccount } = await import("@/server/cashout");
    await expect(saveAccount(SKY.wallet, { exchange: "hata", address: fake(SKY.wallet, 3, 2) })).rejects.toMatchObject({
      status: 409,
      extra: { lookalike: { label: "your Splashz wallet" } },
    });
  });

  it("an unrelated address, or the same one again, needs no confirmation", async () => {
    const { saveAccount } = await import("@/server/cashout");
    // Replaces the confirmed fake above; while it was saved, the real Hata
    // address would itself have looked like it (and been flagged).
    expect((await saveAccount(SKY.wallet, { exchange: "blox", address: BLOX, memo: "123" })).address).toBe(BLOX);
    expect((await saveAccount(SKY.wallet, { exchange: "hata", address: HATA, memo: null })).address).toBe(HATA);
  });

  it("the API answers 409 with the address it imitates", async () => {
    const { POST } = await import("@/app/api/cash-out/accounts/route");
    const body = { exchange: "hata", address: fake(HATA, 4, 4), memo: null };
    const r = await POST(
      new Request("http://localhost/api/cash-out/accounts", {
        method: "POST",
        headers: { "content-type": "application/json", [WALLET_PROOF_HEADER]: SKY.proof() },
        body: JSON.stringify(body),
      }),
    );
    expect(r.status).toBe(409);
    const j = (await r.json()) as { error: string; lookalike: { address: string; label: string } };
    expect(j.lookalike).toEqual({ address: HATA, label: "your saved Hata address" });
    expect(j.error).toBe("This looks like your saved Hata address, but it's a different address. Check every character.");
  });
});
