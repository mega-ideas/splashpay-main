// Admin-side instructions and account readers for the splash_pay program
// (D43): register a shop and open its first ledger page, and read back the
// Config and Shop accounts to check a shop is ready to take payments.
// Layouts are checked against programs/splash-pay/idl in
// tests/unit/shop-admin-onchain.test.ts.
//
// The server only BUILDS these instructions. The program admin signs them in
// their own wallet; nothing here signs or holds a key.

import {
  AccountRole,
  getAddressDecoder,
  getAddressEncoder,
  getU16Encoder,
  type Address,
  type Instruction,
} from "@solana/kit";
import { configPda, ledgerPda, shopPda } from "@/lib/solana/splash-pay";

export const SYSTEM_PROGRAM = "11111111111111111111111111111111" as Address;

export const ADMIN_DISCRIMINATOR = {
  registerShop: Uint8Array.from([206, 29, 211, 170, 44, 208, 166, 77]),
  openLedgerPage: Uint8Array.from([71, 249, 106, 27, 68, 97, 239, 220]),
  configAccount: Uint8Array.from([155, 12, 170, 224, 30, 250, 204, 130]),
  shopAccount: Uint8Array.from([57, 31, 123, 216, 254, 72, 11, 77]),
} as const;

/** Rent the admin's wallet pays: the Shop account (87 bytes) and one ledger page (8,248 bytes). */
export const REGISTER_RENT_LAMPORTS_APPROX = 60_000_000n;

const enc = getAddressEncoder();
const dec = getAddressDecoder();

function startsWith(data: Uint8Array, prefix: Uint8Array): boolean {
  if (data.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++) if (data[i] !== prefix[i]) return false;
  return true;
}

/** `register_shop(shop_id, settlement_wallet, fee_bps, is_demo)`, accounts in IDL order. */
export async function registerShopInstruction(a: {
  programId: Address;
  admin: Address;
  shopId: Uint8Array;
  settlementWallet: Address;
  feeBps: number;
  isDemo: boolean;
}): Promise<Instruction> {
  if (a.shopId.length !== 32) throw new Error("shop_id must be 32 bytes");
  if (!Number.isInteger(a.feeBps) || a.feeBps < 0 || a.feeBps > 100) throw new Error("fee_bps must be 0-100");
  const [config, shop] = await Promise.all([configPda(a.programId), shopPda(a.programId, a.shopId)]);
  const data = new Uint8Array(8 + 32 + 32 + 2 + 1);
  data.set(ADMIN_DISCRIMINATOR.registerShop, 0);
  data.set(a.shopId, 8);
  data.set(enc.encode(a.settlementWallet), 40);
  data.set(getU16Encoder().encode(a.feeBps) as Uint8Array, 72);
  data[74] = a.isDemo ? 1 : 0;
  return {
    programAddress: a.programId,
    accounts: [
      { address: a.admin, role: AccountRole.WRITABLE_SIGNER },
      { address: config, role: AccountRole.READONLY },
      { address: shop, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM, role: AccountRole.READONLY },
    ],
    data,
  };
}

/** `open_ledger_page()` for `page` (the shop's current ledger_pages count). */
export async function openLedgerPageInstruction(a: { programId: Address; admin: Address; shop: Address; page: number }): Promise<Instruction> {
  const [config, ledger] = await Promise.all([configPda(a.programId), ledgerPda(a.programId, a.shop, a.page)]);
  return {
    programAddress: a.programId,
    accounts: [
      { address: a.admin, role: AccountRole.WRITABLE_SIGNER },
      { address: config, role: AccountRole.READONLY },
      { address: a.shop, role: AccountRole.WRITABLE },
      { address: ledger, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM, role: AccountRole.READONLY },
    ],
    data: ADMIN_DISCRIMINATOR.openLedgerPage,
  };
}

export interface OnchainConfig {
  admin: Address;
  pendingAdmin: Address;
  intentSigner: Address;
  feeRecipient: Address;
  paused: boolean;
}

/** Decode the Config account: 8 disc, admin, pending_admin, intent_signer, fee_recipient, paused, bump. */
export function decodeConfigAccount(data: Uint8Array): OnchainConfig | null {
  if (data.length < 8 + 32 * 4 + 2 || !startsWith(data, ADMIN_DISCRIMINATOR.configAccount)) return null;
  return {
    admin: dec.decode(data.subarray(8, 40)),
    pendingAdmin: dec.decode(data.subarray(40, 72)),
    intentSigner: dec.decode(data.subarray(72, 104)),
    feeRecipient: dec.decode(data.subarray(104, 136)),
    paused: data[136] === 1,
  };
}

export interface OnchainShop {
  shopId: Uint8Array;
  settlementWallet: Address;
  status: "live" | "suspended";
  isDemo: boolean;
  feeBps: number;
  ledgerPages: number;
  paidCount: bigint;
}

/**
 * Decode the Shop account: 8 disc, shop_id[32], settlement_wallet, status
 * (Borsh variant index: 0 Live, 1 Suspended), is_demo, fee_bps u16,
 * ledger_pages u16, paid_count u64, bump.
 */
export function decodeShopAccount(data: Uint8Array): OnchainShop | null {
  if (data.length < 8 + 32 + 32 + 1 + 1 + 2 + 2 + 8 + 1 || !startsWith(data, ADMIN_DISCRIMINATOR.shopAccount)) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const status = data[72];
  if (status !== 0 && status !== 1) return null;
  return {
    shopId: data.slice(8, 40),
    settlementWallet: dec.decode(data.subarray(40, 72)),
    status: status === 0 ? "live" : "suspended",
    isDemo: data[73] === 1,
    feeBps: view.getUint16(74, true),
    ledgerPages: view.getUint16(76, true),
    paidCount: view.getBigUint64(78, true),
  };
}

export interface ShopReadiness {
  ready: boolean;
  problems: string[];
}

/**
 * Is the on-chain shop set up so customers can pay it? The settlement wallet
 * must be the one Splash has on file, the shop live, and ledger page 0 open.
 */
export function shopReadiness(
  onchain: OnchainShop | null,
  want: { settlementWallet: string; isDemo: boolean; settleAccountExists?: boolean; settleSymbol?: string },
): ShopReadiness {
  if (!onchain) return { ready: false, problems: ["Not registered on-chain yet (register_shop)."] };
  const problems: string[] = [];
  if (onchain.settlementWallet !== want.settlementWallet) {
    problems.push("The on-chain settlement wallet isn't the wallet on file. Fix it with update_shop before going live.");
  }
  if (onchain.status !== "live") problems.push("The shop is suspended on-chain.");
  if (onchain.ledgerPages < 1) problems.push("No order ledger page yet (open_ledger_page).");
  if (onchain.isDemo !== want.isDemo) problems.push(want.isDemo ? "On-chain it isn't marked as a demo shop." : "On-chain it's marked as a demo shop.");
  if (want.settleAccountExists === false) {
    problems.push(`The settlement wallet has no ${want.settleSymbol ?? "settlement"} token account yet. Create it (about 0.002 SOL rent, paid by the shop or Move Labs) before going live.`);
  }
  return { ready: problems.length === 0, problems };
}
