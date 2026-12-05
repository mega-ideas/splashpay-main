import { describe, expect, it } from "vitest";
import { verifyTransfer } from "@/lib/transfers/verify";
import type { ObservedTransaction } from "@/lib/orders/verify";

const MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const OTHER = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
const A = "Alice11111111111111111111111111111111111111";
const B = "Bob1111111111111111111111111111111111111111";

function tx(over: Partial<ObservedTransaction> & { aPre?: string; aPost?: string; bPre?: string | null; bPost?: string; mint?: string }): ObservedTransaction {
  const mint = over.mint ?? MINT;
  const pre = [{ accountIndex: 1, mint, owner: A, uiTokenAmount: { amount: over.aPre ?? "100000000" } }];
  if (over.bPre !== null) pre.push({ accountIndex: 2, mint, owner: B, uiTokenAmount: { amount: over.bPre ?? "0" } });
  return {
    err: over.err ?? null,
    logs: [],
    preTokenBalances: pre,
    postTokenBalances: [
      { accountIndex: 1, mint, owner: A, uiTokenAmount: { amount: over.aPost ?? "88000000" } },
      { accountIndex: 2, mint, owner: B, uiTokenAmount: { amount: over.bPost ?? "12000000" } },
    ],
  };
}

const want = { from: A, toOwner: B, mint: MINT, amountBase: 12_000_000n };

describe("verifyTransfer", () => {
  it("accepts the exact amount moving from sender to recipient", () => {
    expect(verifyTransfer(tx({}), want)).toEqual({ ok: true });
  });

  it("accepts a recipient whose token account was created in the same transaction", () => {
    expect(verifyTransfer(tx({ bPre: null }), want)).toEqual({ ok: true });
  });

  it("rejects a failed transaction", () => {
    expect(verifyTransfer(tx({ err: { InstructionError: [0, "x"] } }), want)).toEqual({ ok: false, reason: "failed" });
  });

  it("rejects a different amount, the wrong token or the wrong recipient", () => {
    expect(verifyTransfer(tx({ bPost: "11999999", aPost: "88000001" }), want)).toMatchObject({ ok: false, reason: "not-received" });
    expect(verifyTransfer(tx({ mint: OTHER }), want)).toMatchObject({ ok: false, reason: "not-received" });
    expect(verifyTransfer(tx({}), { ...want, toOwner: "Carol111111111111111111111111111111111111111" })).toMatchObject({ ok: false });
  });

  it("rejects money that didn't come from the sender", () => {
    expect(verifyTransfer(tx({ aPost: "100000000" }), want)).toEqual({ ok: false, reason: "not-sent" });
  });

  it("refuses sending to yourself", () => {
    expect(verifyTransfer(tx({}), { ...want, toOwner: A })).toEqual({ ok: false, reason: "same-wallet" });
  });
});
