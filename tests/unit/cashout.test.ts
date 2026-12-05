import { describe, expect, it } from "vitest";
import { checkCashOut, cleanMemo, FIRST_SEND_CAP_SEN, type CashOutInput } from "@/lib/cashout";

const base: CashOutInput = { cluster: "mainnet-beta", exchange: "hata", symbol: "USDC", amountSen: 2_000n, firstSendDone: false, memo: null };

describe("cash out rules (spec 5.3a)", () => {
  it("allows a first send of RM 20 USDC to Hata", () => {
    expect(checkCashOut(base)).toEqual({ ok: true });
  });

  it("blocks a token the exchange doesn't accept on Solana", () => {
    const r = checkCashOut({ ...base, symbol: "MYRC" });
    expect(r).toMatchObject({ ok: false, code: "token" });
    expect(!r.ok && r.reason).toBe("Hata doesn't accept this token on Solana.");
    expect(checkCashOut({ ...base, exchange: "blox", symbol: "USDC" })).toMatchObject({ ok: false, code: "token" });
    expect(checkCashOut({ ...base, exchange: "blox", symbol: "MYRC" })).toEqual({ ok: true });
  });

  it("caps the first send at RM 20, then lifts the cap", () => {
    expect(checkCashOut({ ...base, amountSen: FIRST_SEND_CAP_SEN + 1n })).toMatchObject({ ok: false, code: "first-send" });
    expect(checkCashOut({ ...base, amountSen: 50_000n, firstSendDone: true })).toEqual({ ok: true });
  });

  it("is mainnet only", () => {
    expect(checkCashOut({ ...base, cluster: "devnet" })).toMatchObject({ ok: false, code: "network" });
  });

  it("refuses zero", () => {
    expect(checkCashOut({ ...base, amountSen: 0n })).toMatchObject({ ok: false, code: "amount" });
  });

  it("cleans memos and rejects odd ones", () => {
    expect(cleanMemo("  123456 ")).toBe("123456");
    expect(cleanMemo("")).toBeNull();
    expect(cleanMemo(null)).toBeNull();
    expect(() => cleanMemo("x".repeat(65))).toThrow();
    expect(() => cleanMemo("tab\there")).toThrow();
  });
});
