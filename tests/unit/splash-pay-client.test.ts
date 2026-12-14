import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { address, getAddressDecoder, getAddressEncoder, getU64Encoder } from "@solana/kit";
import { ed25519 } from "@noble/curves/ed25519.js";
import {
  DISCRIMINATOR,
  INTENT_LEN,
  decodeIntent,
  decodeOrderPaid,
  ed25519Instruction,
  encodeIntent,
  OPEN_PAYER,
  ledgerIsPaid,
  ledgerPage,
  orderPaidFromLogs,
  payInstruction,
  shopIdFromSlug,
} from "@/lib/solana/splash-pay";

const idl = JSON.parse(readFileSync("programs/splash-pay/idl/splash_pay.json", "utf8")) as {
  instructions: Array<{ name: string; discriminator: number[]; accounts: Array<{ name: string; writable?: boolean; signer?: boolean }> }>;
  events: Array<{ name: string; discriminator: number[] }>;
  accounts: Array<{ name: string; discriminator: number[] }>;
};

const PROGRAM = address("SPLASHpay1111111111111111111111111111111111");
const A = (n: number) => getAddressDecoder().decode(new Uint8Array(32).fill(n));

describe("client matches the IDL", () => {
  it("uses the IDL discriminators", () => {
    const pay = idl.instructions.find((i) => i.name === "pay")!;
    expect(Array.from(DISCRIMINATOR.pay)).toEqual(pay.discriminator);
    expect(Array.from(DISCRIMINATOR.orderPaidEvent)).toEqual(idl.events.find((e) => e.name === "OrderPaid")!.discriminator);
    expect(Array.from(DISCRIMINATOR.orderLedgerAccount)).toEqual(
      idl.accounts.find((a) => a.name === "OrderLedger")!.discriminator,
    );
  });

  it("builds pay with accounts in IDL order and the IDL roles", async () => {
    const pay = idl.instructions.find((i) => i.name === "pay")!;
    const ix = await payInstruction({
      programId: PROGRAM,
      payer: A(1),
      shop: A(2),
      settlementWallet: A(3),
      mint: A(4),
      tokenProgram: address("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"),
      orderSeq: 70_000,
      feeToken: A(5),
    });
    expect(ix.accounts).toHaveLength(pay.accounts.length);
    pay.accounts.forEach((acct, k) => {
      const role = ix.accounts![k]!.role;
      // AccountRole bits: 1 = writable, 2 = signer.
      expect(Boolean(role & 1), `${acct.name} writable`).toBe(Boolean(acct.writable));
      expect(Boolean(role & 2), `${acct.name} signer`).toBe(Boolean(acct.signer));
    });
    expect(Array.from(ix.data!)).toEqual(pay.discriminator);
  });

  it("passes the program id for a missing optional fee account", async () => {
    const ix = await payInstruction({
      programId: PROGRAM,
      payer: A(1),
      shop: A(2),
      settlementWallet: A(3),
      mint: A(4),
      tokenProgram: address("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"),
      orderSeq: 1,
    });
    expect(ix.accounts![8]!.address).toBe(PROGRAM);
  });
});

describe("intent", () => {
  const intent = {
    shop: A(7),
    orderSeq: 65_537,
    mint: A(8),
    amount: 18_500_000n,
    fee: 0n,
    payer: A(9),
    expiresAt: 1_765_000_000n,
  };

  it("round-trips the 132-byte layout", () => {
    const bytes = encodeIntent(intent);
    expect(bytes).toHaveLength(INTENT_LEN);
    expect(new TextDecoder().decode(bytes.subarray(0, 8))).toBe("SPLPAY01");
    expect(decodeIntent(bytes)).toEqual(intent);
    expect(ledgerPage(intent.orderSeq)).toBe(1);
  });

  it("writes OPEN_PAYER as the 32 zero bytes the program reads as \"any payer\"", () => {
    // pay.rs skips the payer check only for Pubkey::default(). If this constant
    // ever stopped being all zeros, a payment QR would be signed to a payer no
    // wallet could match and every scan would fail - so pin the bytes, not the
    // base58 spelling.
    const bytes = encodeIntent({ ...intent, payer: OPEN_PAYER });
    expect(Array.from(bytes.subarray(92, 124))).toEqual(new Array(32).fill(0));
    expect(decodeIntent(bytes).payer).toBe(OPEN_PAYER);
  });

  it("rejects zero amounts and bad sequence numbers", () => {
    expect(() => encodeIntent({ ...intent, amount: 0n })).toThrow();
    expect(() => encodeIntent({ ...intent, orderSeq: -1 })).toThrow();
  });

  it("builds an ed25519 instruction the precompile accepts", () => {
    const secret = ed25519.utils.randomSecretKey();
    const pub = ed25519.getPublicKey(secret);
    const msg = encodeIntent(intent);
    const sig = ed25519.sign(msg, secret);
    const ix = ed25519Instruction(pub, sig, msg);
    const d = ix.data!;
    const v = new DataView(d.buffer, d.byteOffset);
    expect(d[0]).toBe(1);
    for (const at of [4, 8, 14]) expect(v.getUint16(at, true)).toBe(0xffff);
    const sigOff = v.getUint16(2, true);
    const keyOff = v.getUint16(6, true);
    const msgOff = v.getUint16(10, true);
    const msgLen = v.getUint16(12, true);
    expect(ed25519.verify(d.subarray(sigOff, sigOff + 64), d.subarray(msgOff, msgOff + msgLen), d.subarray(keyOff, keyOff + 32))).toBe(
      true,
    );
  });
});

describe("OrderPaid event", () => {
  function eventBytes() {
    const e = getAddressEncoder();
    const parts = [
      DISCRIMINATOR.orderPaidEvent,
      e.encode(A(2)),
      Uint8Array.from([5, 0, 0, 0]),
      e.encode(A(1)),
      e.encode(A(4)),
      getU64Encoder().encode(18_500_000n) as Uint8Array,
      new Uint8Array(8),
      e.encode(A(3)),
      Uint8Array.from([1, 0, 0, 0, 0, 0, 0, 0]),
    ];
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  }

  it("decodes the event", () => {
    const ev = decodeOrderPaid(eventBytes())!;
    expect(ev.orderSeq).toBe(5);
    expect(ev.amount).toBe(18_500_000n);
    expect(ev.settlementWallet).toBe(A(3));
  });

  it("only trusts data logged inside our program", () => {
    const b64 = Buffer.from(eventBytes()).toString("base64");
    const logs = [
      `Program ${PROGRAM} invoke [1]`,
      `Program data: ${b64}`,
      "Program TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA invoke [2]",
      `Program data: ${b64}`,
      "Program TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA success",
      `Program ${PROGRAM} success`,
      "Program Evil111111111111111111111111111111111111 invoke [1]",
      `Program data: ${b64}`,
      "Program Evil111111111111111111111111111111111111 success",
    ];
    expect(orderPaidFromLogs(logs, PROGRAM)).toHaveLength(1);
  });
});

describe("ledger bits and shop ids", () => {
  it("reads one order's bit", () => {
    const data = new Uint8Array(56 + 8192);
    data.set(DISCRIMINATOR.orderLedgerAccount, 0);
    data[56 + 1] = 0b0000_0100; // bit 10
    expect(ledgerIsPaid(data, 10)).toBe(true);
    expect(ledgerIsPaid(data, 65_536 + 10)).toBe(true); // same bit on page 1
    expect(ledgerIsPaid(data, 11)).toBe(false);
  });

  it("pads slugs to 32 bytes", () => {
    const id = shopIdFromSlug("kopi-corner");
    expect(id).toHaveLength(32);
    expect(id[11]).toBe(0);
    expect(() => shopIdFromSlug("x".repeat(33))).toThrow();
  });
});
