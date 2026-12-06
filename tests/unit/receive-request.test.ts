import { describe, expect, it } from "vitest";
import { requestAmount, solanaPayRequestUrl } from "@/lib/receive";

const ME = "CJgNr76mw4yX4ED6LabDQjKdn64x7d4ySzVDLUgdCX7T";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

describe("Request amount (Solana Pay)", () => {
  it("canonical decimal amounts", () => {
    expect(requestAmount("12.50", 6)).toBe("12.5");
    expect(requestAmount("007", 6)).toBe("7");
    expect(requestAmount("0.000001", 6)).toBe("0.000001");
    expect(requestAmount("1,000", 6)).toBe("1000");
  });

  it("refuses what isn't a positive amount the token can hold", () => {
    expect(requestAmount("", 6)).toBeNull();
    expect(requestAmount("0", 6)).toBeNull();
    expect(requestAmount("0.00", 6)).toBeNull();
    expect(requestAmount("-1", 6)).toBeNull();
    expect(requestAmount("1e3", 6)).toBeNull();
    expect(requestAmount("0.0000001", 6)).toBeNull();
    expect(requestAmount(".5", 6)).toBeNull();
  });

  it("builds solana:<address>?amount=&spl-token=&label=Splashz", () => {
    expect(solanaPayRequestUrl({ address: ME, amount: "12.5", mint: USDC })).toBe(`solana:${ME}?amount=12.5&spl-token=${USDC}&label=Splashz`);
    expect(() => solanaPayRequestUrl({ address: "nope", amount: "1", mint: USDC })).toThrow();
    expect(() => solanaPayRequestUrl({ address: ME, amount: "1&x=y", mint: USDC })).toThrow();
  });
});
