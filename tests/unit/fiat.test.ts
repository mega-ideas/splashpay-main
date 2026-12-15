import { describe, it, expect } from "vitest";
import { toFixed, senToMinor, FIAT_CURRENCIES } from "@/server/fiat";

// Cash accounts are a concept, but the arithmetic behind them is not: the
// figures come from the wallet's real balance at live rates, so they get
// the same integer treatment as every other money path here.

describe("reading a rate from CoinGecko", () => {
  it("takes a number or a string", () => {
    expect(toFixed(0.79)).toBe(79_000_000n);
    expect(toFixed("0.79")).toBe(79_000_000n);
  });

  it("refuses anything that isn't a usable rate", () => {
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, null, undefined, "", "abc", {}]) {
      expect(toFixed(bad)).toBeNull();
    }
  });
});

describe("valuing a balance in ordinary money", () => {
  const MYR_PER_USDC = 419_000_000n; // RM 4.19

  it("converts ringgit to pounds through the dollar", () => {
    // RM 41.90 = 10 USDC = £7.90 at 0.79
    expect(senToMinor(4190n, MYR_PER_USDC, 79_000_000n)).toBe(790n);
  });

  it("converts to a currency worth more than the dollar", () => {
    // RM 41.90 = 10 USDC = €9.20 at 0.92
    expect(senToMinor(4190n, MYR_PER_USDC, 92_000_000n)).toBe(920n);
  });

  it("gives nothing rather than a wrong number when a rate is missing", () => {
    expect(senToMinor(4190n, MYR_PER_USDC, 0n)).toBeNull();
    expect(senToMinor(4190n, 0n, 79_000_000n)).toBeNull();
  });

  it("stays a bigint", () => {
    expect(typeof senToMinor(4190n, MYR_PER_USDC, 79_000_000n)).toBe("bigint");
  });

  it("values an empty wallet as nothing, not as an error", () => {
    expect(senToMinor(0n, MYR_PER_USDC, 79_000_000n)).toBe(0n);
  });
});

describe("the currencies offered", () => {
  it("covers the ones a Malaysian business actually gets paid in", () => {
    const codes = FIAT_CURRENCIES.map((c) => c.code);
    for (const c of ["usd", "gbp", "eur", "cad", "sgd", "aud"]) expect(codes).toContain(c);
  });

  it("gives every currency a symbol and a name, so no row reads as a code alone", () => {
    for (const c of FIAT_CURRENCIES) {
      expect(c.symbol.length).toBeGreaterThan(0);
      expect(c.name.length).toBeGreaterThan(3);
    }
  });
});
