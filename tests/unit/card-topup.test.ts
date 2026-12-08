import { describe, expect, it } from "vitest";
import { SOLANA_MAINNET_CAIP2, TOPUP_MAX, TOPUP_MIN, cardTopUpEnabled, cardTopUpOptions, parseTopUpAmount } from "@/lib/card-topup";

const ADDR = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

describe("card top-up", () => {
  it("is on only on mainnet with the flag set", () => {
    expect(cardTopUpEnabled({ cluster: "mainnet-beta", flag: "true" })).toBe(true);
    expect(cardTopUpEnabled({ cluster: "devnet", flag: "true" })).toBe(false);
    expect(cardTopUpEnabled({ cluster: "mainnet-beta", flag: undefined })).toBe(false);
    expect(cardTopUpEnabled({ cluster: "mainnet-beta", flag: "1" })).toBe(false);
  });

  it("takes whole amounts within the limits only", () => {
    expect(parseTopUpAmount("50")).toBe(50);
    expect(parseTopUpAmount(String(TOPUP_MIN))).toBe(TOPUP_MIN);
    expect(parseTopUpAmount(String(TOPUP_MAX))).toBe(TOPUP_MAX);
    for (const bad of ["", "0", "9", "10.5", "050", "-20", "1e3", String(TOPUP_MAX + 1), "abc"]) expect(parseTopUpAmount(bad)).toBeNull();
  });

  it("sends USDC on Solana mainnet to the person's own address", () => {
    const o = cardTopUpOptions({ address: ADDR, method: "apple_pay", currency: "myr", amount: 50 });
    expect(o.destination).toEqual({ address: ADDR, chain: SOLANA_MAINNET_CAIP2, asset: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" });
    expect(o.fiat).toEqual({
      source: { assets: ["myr"], defaultAsset: "myr" },
      environment: "production",
      defaultAmount: "50",
      preferredPaymentMethod: "APPLE_PAY",
    });
    expect(cardTopUpOptions({ address: ADDR, method: "card", currency: "usd", amount: 20 }).fiat.preferredPaymentMethod).toBe("CREDIT_DEBIT_CARD");
  });

  it("refuses a bad address or amount", () => {
    expect(() => cardTopUpOptions({ address: "not-an-address", method: "card", currency: "myr", amount: 50 })).toThrow();
    expect(() => cardTopUpOptions({ address: ADDR, method: "card", currency: "myr", amount: 5 })).toThrow();
  });
});
