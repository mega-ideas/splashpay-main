import { beforeAll, describe, expect, it } from "vitest";
import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddressDecoder } from "@solana/kit";
import { encodeWalletProof, walletProofMessage } from "@/lib/wallet-proof";

// Throwaway keys made here, signing only the "this is my wallet" message.
function wallet() {
  const secret = ed25519.utils.randomSecretKey();
  const addr = getAddressDecoder().decode(ed25519.getPublicKey(secret)) as string;
  const proof = (issuedAt = new Date().toISOString()) =>
    encodeWalletProof({
      wallet: addr,
      issuedAt,
      signature: Buffer.from(ed25519.sign(new TextEncoder().encode(walletProofMessage(addr, issuedAt, "localhost", "devnet")), secret)).toString("base64"),
    });
  return { address: addr, proof };
}

const admin = wallet();
const other = wallet();
const req = (proof?: string) => new Request("http://localhost/api/admin/shops", { headers: proof ? { "x-wallet-proof": proof } : {} });

let mod: typeof import("@/server/admin");

beforeAll(async () => {
  process.env.ADMIN_WALLETS = ` ${admin.address} , not-an-address,`;
  mod = await import("@/server/admin");
});

describe("ADMIN_WALLETS", () => {
  it("keeps valid addresses only", () => {
    expect([...mod.adminWallets(` ${admin.address} ,junk,, ${other.address}`)]).toEqual([admin.address, other.address]);
    expect(mod.adminWallets("").size).toBe(0);
  });
});

describe("requireAdmin", () => {
  it("401 without a proof, or with a stale one", () => {
    expect(() => mod.requireAdmin(req())).toThrow(expect.objectContaining({ status: 401 }));
    expect(() => mod.requireAdmin(req(admin.proof(new Date(Date.now() - 13 * 3600_000).toISOString())))).toThrow(expect.objectContaining({ status: 401 }));
  });

  it("403 for a wallet that isn't on the list", () => {
    expect(() => mod.requireAdmin(req(other.proof()))).toThrow(expect.objectContaining({ status: 403 }));
  });

  it("the admin wallet passes", () => {
    expect(mod.requireAdmin(req(admin.proof()))).toBe(admin.address);
  });
});
