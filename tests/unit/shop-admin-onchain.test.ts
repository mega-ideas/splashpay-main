import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { address, getAddressDecoder, getAddressEncoder } from "@solana/kit";
import {
  ADMIN_DISCRIMINATOR,
  decodeConfigAccount,
  decodeShopAccount,
  openLedgerPageInstruction,
  registerShopInstruction,
  shopReadiness,
} from "@/lib/solana/shop-admin";
import { configPda, ledgerPda, shopIdFromSlug, shopPda } from "@/lib/solana/splash-pay";

const idl = JSON.parse(readFileSync("programs/splash-pay/idl/splash_pay.json", "utf8")) as {
  instructions: Array<{ name: string; discriminator: number[]; accounts: Array<{ name: string; writable?: boolean; signer?: boolean }> }>;
  accounts: Array<{ name: string; discriminator: number[] }>;
};

const PROGRAM = address("SPLASHpay1111111111111111111111111111111111");
const A = (n: number) => getAddressDecoder().decode(new Uint8Array(32).fill(n));
const ix = (name: string) => idl.instructions.find((i) => i.name === name)!;

function expectRoles(built: { accounts?: readonly { role: number }[] }, name: string) {
  const want = ix(name).accounts;
  expect(built.accounts).toHaveLength(want.length);
  want.forEach((acct, k) => {
    const role = built.accounts![k]!.role;
    // AccountRole bits: 1 = writable, 2 = signer.
    expect(Boolean(role & 1), `${acct.name} writable`).toBe(Boolean(acct.writable));
    expect(Boolean(role & 2), `${acct.name} signer`).toBe(Boolean(acct.signer));
  });
}

describe("admin instructions match the IDL", () => {
  it("uses the IDL discriminators", () => {
    expect(Array.from(ADMIN_DISCRIMINATOR.registerShop)).toEqual(ix("register_shop").discriminator);
    expect(Array.from(ADMIN_DISCRIMINATOR.openLedgerPage)).toEqual(ix("open_ledger_page").discriminator);
    expect(Array.from(ADMIN_DISCRIMINATOR.configAccount)).toEqual(idl.accounts.find((a) => a.name === "Config")!.discriminator);
    expect(Array.from(ADMIN_DISCRIMINATOR.shopAccount)).toEqual(idl.accounts.find((a) => a.name === "Shop")!.discriminator);
  });

  it("register_shop: accounts in IDL order, the same shop PDA checkout uses, Borsh args", async () => {
    const shopId = shopIdFromSlug("kedai-kopi");
    const built = await registerShopInstruction({ programId: PROGRAM, admin: A(1), shopId, settlementWallet: A(3), feeBps: 0, isDemo: true });
    expectRoles(built, "register_shop");
    expect(built.accounts![0]!.address).toBe(A(1));
    expect(built.accounts![1]!.address).toBe(await configPda(PROGRAM));
    expect(built.accounts![2]!.address).toBe(await shopPda(PROGRAM, shopId));
    expect(built.accounts![3]!.address).toBe("11111111111111111111111111111111");
    const data = built.data!;
    expect(data).toHaveLength(8 + 32 + 32 + 2 + 1);
    expect(Array.from(data.subarray(8, 40))).toEqual(Array.from(shopId));
    expect(getAddressDecoder().decode(data.subarray(40, 72))).toBe(A(3));
    expect(Array.from(data.subarray(72, 75))).toEqual([0, 0, 1]);
  });

  it("register_shop refuses a fee above 1% and a bad shop id", async () => {
    await expect(registerShopInstruction({ programId: PROGRAM, admin: A(1), shopId: shopIdFromSlug("x"), settlementWallet: A(3), feeBps: 101, isDemo: false })).rejects.toThrow();
    await expect(registerShopInstruction({ programId: PROGRAM, admin: A(1), shopId: new Uint8Array(31), settlementWallet: A(3), feeBps: 0, isDemo: false })).rejects.toThrow();
  });

  it("open_ledger_page: accounts in IDL order, ledger page 0", async () => {
    const shop = A(7);
    const built = await openLedgerPageInstruction({ programId: PROGRAM, admin: A(1), shop, page: 0 });
    expectRoles(built, "open_ledger_page");
    expect(built.accounts![3]!.address).toBe(await ledgerPda(PROGRAM, shop, 0));
    expect(Array.from(built.data!)).toEqual(ix("open_ledger_page").discriminator);
  });
});

describe("account readers", () => {
  const enc = getAddressEncoder();

  function configBytes(admin: string) {
    const b = new Uint8Array(8 + 32 * 4 + 2);
    b.set(ADMIN_DISCRIMINATOR.configAccount);
    b.set(enc.encode(address(admin)), 8);
    b.set(enc.encode(A(2)), 40);
    b.set(enc.encode(A(3)), 72);
    b.set(enc.encode(A(4)), 104);
    b[136] = 1;
    return b;
  }

  function shopBytes(o: { wallet: string; status: 0 | 1; isDemo: boolean; ledgerPages: number }) {
    const b = new Uint8Array(8 + 32 + 32 + 1 + 1 + 2 + 2 + 8 + 1);
    const v = new DataView(b.buffer);
    b.set(ADMIN_DISCRIMINATOR.shopAccount);
    b.set(shopIdFromSlug("kedai-kopi"), 8);
    b.set(enc.encode(address(o.wallet)), 40);
    b[72] = o.status;
    b[73] = o.isDemo ? 1 : 0;
    v.setUint16(74, 0, true);
    v.setUint16(76, o.ledgerPages, true);
    v.setBigUint64(78, 12n, true);
    return b;
  }

  it("reads Config", () => {
    expect(decodeConfigAccount(configBytes(A(1)))).toEqual({ admin: A(1), pendingAdmin: A(2), intentSigner: A(3), feeRecipient: A(4), paused: true });
    const wrong = configBytes(A(1));
    wrong[0] = 0;
    expect(decodeConfigAccount(wrong)).toBeNull();
    expect(decodeConfigAccount(new Uint8Array(10))).toBeNull();
  });

  it("reads Shop", () => {
    const s = decodeShopAccount(shopBytes({ wallet: A(5), status: 0, isDemo: false, ledgerPages: 1 }))!;
    expect(s.settlementWallet).toBe(A(5));
    expect(s.status).toBe("live");
    expect(s.ledgerPages).toBe(1);
    expect(s.paidCount).toBe(12n);
    expect(decodeShopAccount(shopBytes({ wallet: A(5), status: 1, isDemo: false, ledgerPages: 1 }))!.status).toBe("suspended");
  });

  it("is ready only with the wallet on file, live, a ledger page and the same demo flag", () => {
    const want = { settlementWallet: A(5), isDemo: false };
    const ok = decodeShopAccount(shopBytes({ wallet: A(5), status: 0, isDemo: false, ledgerPages: 1 }));
    expect(shopReadiness(ok, want)).toEqual({ ready: true, problems: [] });
    expect(shopReadiness(null, want).ready).toBe(false);
    expect(shopReadiness(decodeShopAccount(shopBytes({ wallet: A(6), status: 0, isDemo: false, ledgerPages: 1 })), want).ready).toBe(false);
    expect(shopReadiness(decodeShopAccount(shopBytes({ wallet: A(5), status: 1, isDemo: false, ledgerPages: 1 })), want).ready).toBe(false);
    expect(shopReadiness(decodeShopAccount(shopBytes({ wallet: A(5), status: 0, isDemo: false, ledgerPages: 0 })), want).ready).toBe(false);
    expect(shopReadiness(decodeShopAccount(shopBytes({ wallet: A(5), status: 0, isDemo: true, ledgerPages: 1 })), want).ready).toBe(false);
  });
});
