import { describe, it, expect } from "vitest";
import { senFor, MAX_OTHER_TOKENS } from "@/server/held-tokens";

// Valuing a token nobody vetted, in a currency the person actually thinks
// in. Money stays integers the whole way: the price arrives as a decimal
// string from CoinGecko and is scaled to 1e8 before it meets a balance, so
// no float ever touches a figure shown as ringgit.

const MYR_PER_USD = 419_000_000n; // RM 4.19, 1e8 fixed point

describe("valuing a held token in sen", () => {
  it("prices a whole token", () => {
    // 1 token at US$10, RM 4.19/US$ = RM 41.90 = 4190 sen
    expect(senFor(1_000_000_000n, 9, 10, MYR_PER_USD)).toBe(4190n);
  });

  it("prices a fraction of a token", () => {
    // 0.5 token at US$10 = RM 20.95 = 2095 sen
    expect(senFor(500_000_000n, 9, 10, MYR_PER_USD)).toBe(2095n);
  });

  it("handles six-decimal tokens, which most SPL tokens are", () => {
    expect(senFor(2_000_000n, 6, 1, MYR_PER_USD)).toBe(838n); // 2 × RM 4.19
  });

  it("handles a token worth a tiny fraction of a cent without blowing up", () => {
    // 1,000,000 tokens at US$0.0000004 = RM 1.676 -> 167 sen, rounded down
    expect(senFor(1_000_000_000_000n, 6, 0.0000004, MYR_PER_USD)).toBe(167n);
  });

  it("never invents value", () => {
    expect(senFor(0n, 9, 10, MYR_PER_USD)).toBeNull();
    expect(senFor(-1n, 9, 10, MYR_PER_USD)).toBeNull();
    expect(senFor(1_000_000_000n, 9, 0, MYR_PER_USD)).toBeNull();
    expect(senFor(1_000_000_000n, 9, -5, MYR_PER_USD)).toBeNull();
    expect(senFor(1_000_000_000n, 9, Number.NaN, MYR_PER_USD)).toBeNull();
    expect(senFor(1_000_000_000n, 9, Number.POSITIVE_INFINITY, MYR_PER_USD)).toBeNull();
  });

  it("rounds a sub-sen holding down to nothing rather than up to a cent", () => {
    // Showing RM 0.01 for dust a person cannot spend is a small lie.
    expect(senFor(1n, 9, 0.0000001, MYR_PER_USD)).toBe(0n);
  });

  it("returns a bigint, never a float", () => {
    expect(typeof senFor(1_000_000_000n, 9, 10, MYR_PER_USD)).toBe("bigint");
  });
});

describe("how many unknown tokens get priced", () => {
  it("is capped, because each one costs two CoinGecko calls", () => {
    expect(MAX_OTHER_TOKENS).toBeGreaterThan(0);
    expect(MAX_OTHER_TOKENS).toBeLessThanOrEqual(10);
  });
});
