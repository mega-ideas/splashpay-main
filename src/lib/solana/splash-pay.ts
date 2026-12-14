// Hand-written client for the splash_pay program. Discriminators, account
// order and layouts are checked against programs/splash-pay/idl in
// tests/unit/splash-pay-client.test.ts, so a program change that breaks the
// client fails CI instead of failing a payment.

import {
  AccountRole,
  address,
  getAddressDecoder,
  getAddressEncoder,
  getI64Decoder,
  getI64Encoder,
  getProgramDerivedAddress,
  getU16Encoder,
  getU32Decoder,
  getU32Encoder,
  getU64Decoder,
  getU64Encoder,
  type Address,
  type Instruction,
} from "@solana/kit";

export const ED25519_PROGRAM = address("Ed25519SigVerify111111111111111111111111111");
export const INSTRUCTIONS_SYSVAR = address("Sysvar1nstructions1111111111111111111111111");
export const ASSOCIATED_TOKEN_PROGRAM = address("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");

export const INTENT_TAG = new TextEncoder().encode("SPLPAY01");
export const INTENT_LEN = 132;
export const ORDERS_PER_PAGE = 65_536;
export const MAX_INTENT_TTL_SECS = 900;

export const DISCRIMINATOR = {
  pay: Uint8Array.from([119, 18, 216, 65, 192, 117, 122, 220]),
  orderPaidEvent: Uint8Array.from([228, 254, 193, 72, 11, 166, 51, 231]),
  orderLedgerAccount: Uint8Array.from([216, 168, 209, 28, 163, 58, 229, 87]),
} as const;

const enc = getAddressEncoder();
const dec = getAddressDecoder();

export interface PaymentIntent {
  shop: Address;
  orderSeq: number;
  mint: Address;
  amount: bigint;
  fee: bigint;
  payer: Address;
  expiresAt: bigint;
}

/**
 * The intent payer that means "anyone may settle this order". The program
 * reads Pubkey::default() that way (instructions/pay.rs), which is what lets
 * a payment QR be paid by a wallet the order was never built for. Every other
 * check still holds: the shop, the order number, the mint, the amount and the
 * expiry are all signed into the intent, and the ledger bit still settles it
 * exactly once.
 */
export const OPEN_PAYER = "11111111111111111111111111111111" as Address;

export function encodeIntent(i: PaymentIntent): Uint8Array {
  if (!Number.isInteger(i.orderSeq) || i.orderSeq < 0 || i.orderSeq > 0xffff_ffff) throw new Error("bad order_seq");
  if (i.amount <= 0n || i.amount >= 1n << 64n) throw new Error("bad amount");
  if (i.fee < 0n || i.fee >= 1n << 64n) throw new Error("bad fee");
  const out = new Uint8Array(INTENT_LEN);
  out.set(INTENT_TAG, 0);
  out.set(enc.encode(i.shop), 8);
  out.set(getU32Encoder().encode(i.orderSeq), 40);
  out.set(enc.encode(i.mint), 44);
  out.set(getU64Encoder().encode(i.amount), 76);
  out.set(getU64Encoder().encode(i.fee), 84);
  out.set(enc.encode(i.payer), 92);
  out.set(getI64Encoder().encode(i.expiresAt), 124);
  return out;
}

export function decodeIntent(b: Uint8Array): PaymentIntent {
  if (b.length !== INTENT_LEN) throw new Error("bad intent length");
  for (let k = 0; k < 8; k++) if (b[k] !== INTENT_TAG[k]) throw new Error("bad intent tag");
  return {
    shop: dec.decode(b.subarray(8, 40)),
    orderSeq: getU32Decoder().decode(b.subarray(40, 44)),
    mint: dec.decode(b.subarray(44, 76)),
    amount: getU64Decoder().decode(b.subarray(76, 84)),
    fee: getU64Decoder().decode(b.subarray(84, 92)),
    payer: dec.decode(b.subarray(92, 124)),
    expiresAt: getI64Decoder().decode(b.subarray(124, 132)),
  };
}

export const ledgerPage = (orderSeq: number) => Math.floor(orderSeq / ORDERS_PER_PAGE);

/**
 * Ed25519 precompile instruction carrying one signature over the intent.
 * Every offset points into this same instruction (index u16::MAX), which is
 * exactly what the program requires.
 */
export function ed25519Instruction(signerPubkey: Uint8Array, signature: Uint8Array, message: Uint8Array): Instruction {
  if (signerPubkey.length !== 32 || signature.length !== 64) throw new Error("bad ed25519 input");
  const HEADER = 16;
  const keyOff = HEADER;
  const sigOff = keyOff + 32;
  const msgOff = sigOff + 64;
  const data = new Uint8Array(msgOff + message.length);
  const view = new DataView(data.buffer);
  data[0] = 1; // one signature
  data[1] = 0; // padding
  view.setUint16(2, sigOff, true);
  view.setUint16(4, 0xffff, true);
  view.setUint16(6, keyOff, true);
  view.setUint16(8, 0xffff, true);
  view.setUint16(10, msgOff, true);
  view.setUint16(12, message.length, true);
  view.setUint16(14, 0xffff, true);
  data.set(signerPubkey, keyOff);
  data.set(signature, sigOff);
  data.set(message, msgOff);
  return { programAddress: ED25519_PROGRAM, accounts: [], data };
}

export async function configPda(programId: Address): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({ programAddress: programId, seeds: ["config"] });
  return pda;
}

export async function shopPda(programId: Address, shopId: Uint8Array): Promise<Address> {
  if (shopId.length !== 32) throw new Error("shop_id must be 32 bytes");
  const [pda] = await getProgramDerivedAddress({ programAddress: programId, seeds: ["shop", shopId] });
  return pda;
}

export async function ledgerPda(programId: Address, shop: Address, page: number): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: programId,
    seeds: ["ledger", enc.encode(shop), getU16Encoder().encode(page)],
  });
  return pda;
}

export async function mintRulePda(programId: Address, mint: Address): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({ programAddress: programId, seeds: ["mint_rule", enc.encode(mint)] });
  return pda;
}

export async function associatedTokenAddress(owner: Address, mint: Address, tokenProgram: Address): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: ASSOCIATED_TOKEN_PROGRAM,
    seeds: [enc.encode(owner), enc.encode(tokenProgram), enc.encode(mint)],
  });
  return pda;
}

export interface PayAccounts {
  programId: Address;
  payer: Address;
  shop: Address;
  settlementWallet: Address;
  mint: Address;
  tokenProgram: Address;
  orderSeq: number;
  /** Fee recipient's token account, when the intent carries a fee. */
  feeToken?: Address | null;
}

/** The `pay` instruction, accounts in IDL order. */
export async function payInstruction(a: PayAccounts): Promise<Instruction> {
  const [config, ledger, mintRule, payerToken, shopToken] = await Promise.all([
    configPda(a.programId),
    ledgerPda(a.programId, a.shop, ledgerPage(a.orderSeq)),
    mintRulePda(a.programId, a.mint),
    associatedTokenAddress(a.payer, a.mint, a.tokenProgram),
    associatedTokenAddress(a.settlementWallet, a.mint, a.tokenProgram),
  ]);
  return {
    programAddress: a.programId,
    accounts: [
      { address: a.payer, role: AccountRole.READONLY_SIGNER },
      { address: config, role: AccountRole.READONLY },
      { address: a.shop, role: AccountRole.WRITABLE },
      { address: ledger, role: AccountRole.WRITABLE },
      { address: mintRule, role: AccountRole.READONLY },
      { address: a.mint, role: AccountRole.READONLY },
      { address: payerToken, role: AccountRole.WRITABLE },
      { address: shopToken, role: AccountRole.WRITABLE },
      // Anchor encodes a missing optional account as the program id itself.
      a.feeToken
        ? { address: a.feeToken, role: AccountRole.WRITABLE }
        : { address: a.programId, role: AccountRole.READONLY },
      { address: a.tokenProgram, role: AccountRole.READONLY },
      { address: ASSOCIATED_TOKEN_PROGRAM, role: AccountRole.READONLY },
      { address: INSTRUCTIONS_SYSVAR, role: AccountRole.READONLY },
    ],
    data: DISCRIMINATOR.pay,
  };
}

export interface OrderPaidEvent {
  shop: Address;
  orderSeq: number;
  payer: Address;
  mint: Address;
  amount: bigint;
  fee: bigint;
  settlementWallet: Address;
  paidAt: bigint;
}

const ORDER_PAID_LEN = 8 + 32 + 4 + 32 + 32 + 8 + 8 + 32 + 8;

/** Decode an OrderPaid event from its raw bytes (base64 "Program data:" log). */
export function decodeOrderPaid(raw: Uint8Array): OrderPaidEvent | null {
  if (raw.length !== ORDER_PAID_LEN) return null;
  for (let k = 0; k < 8; k++) if (raw[k] !== DISCRIMINATOR.orderPaidEvent[k]) return null;
  let o = 8;
  const take = (n: number) => raw.subarray(o, (o += n));
  return {
    shop: dec.decode(take(32)),
    orderSeq: getU32Decoder().decode(take(4)),
    payer: dec.decode(take(32)),
    mint: dec.decode(take(32)),
    amount: getU64Decoder().decode(take(8)),
    fee: getU64Decoder().decode(take(8)),
    settlementWallet: dec.decode(take(32)),
    paidAt: getI64Decoder().decode(take(8)),
  };
}

/** Find OrderPaid events in transaction logs emitted by `programId`. */
export function orderPaidFromLogs(logs: readonly string[], programId: string): OrderPaidEvent[] {
  const out: OrderPaidEvent[] = [];
  const stack: string[] = [];
  for (const line of logs) {
    const invoke = /^Program (\w+) invoke \[\d+\]$/.exec(line);
    if (invoke?.[1]) {
      stack.push(invoke[1]);
      continue;
    }
    if (/^Program \w+ (success|failed)/.test(line)) {
      stack.pop();
      continue;
    }
    // Only trust event data logged while our program is the one executing.
    if (line.startsWith("Program data: ") && stack[stack.length - 1] === programId) {
      const bytes = Uint8Array.from(atob(line.slice("Program data: ".length)), (c) => c.charCodeAt(0));
      const ev = decodeOrderPaid(bytes);
      if (ev) out.push(ev);
    }
  }
  return out;
}

/** Shop ids are 32 bytes: the slug, UTF-8, zero padded. */
export function shopIdFromSlug(slug: string): Uint8Array {
  const b = new TextEncoder().encode(slug);
  if (b.length === 0 || b.length > 32) throw new Error("slug must be 1-32 bytes");
  const out = new Uint8Array(32);
  out.set(b);
  return out;
}

/** Read one order's bit from a raw OrderLedger account. */
export function ledgerIsPaid(accountData: Uint8Array, orderSeq: number): boolean {
  // 8 disc + 32 shop + 8 paid + 2 page + 1 bump + 5 reserved = 56
  const BITS_AT = 56;
  for (let k = 0; k < 8; k++) if (accountData[k] !== DISCRIMINATOR.orderLedgerAccount[k]) throw new Error("not a ledger");
  const bit = orderSeq % ORDERS_PER_PAGE;
  const byte = accountData[BITS_AT + (bit >> 3)];
  if (byte === undefined) throw new Error("short ledger");
  return (byte & (1 << (bit & 7))) !== 0;
}
