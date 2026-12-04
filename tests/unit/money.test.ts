import { describe, expect, it } from "vitest";
import {
  MoneyError,
  bpsOf,
  deviationBps,
  formatRate,
  formatRinggit,
  formatUnits,
  parseDecimal,
  parseRinggit,
  priceToFixed,
  ringgitParts,
  senToMyrcBase,
  senToUsdBase,
  usdBaseToSen,
} from "@/lib/money";

describe("parseDecimal", () => {
  it("scales plain decimals", () => {
    expect(parseDecimal("4.14", 8)).toBe(414_000_000n);
    expect(parseDecimal("0", 2)).toBe(0n);
    expect(parseDecimal("12", 2)).toBe(1200n);
  });
  it("rounds half up past the scale", () => {
    expect(parseDecimal("1.005", 2)).toBe(101n);
    expect(parseDecimal("1.004", 2)).toBe(100n);
  });
  it("rejects anything that is not a plain decimal", () => {
    for (const bad of ["", "-1", "1e5", "abc", "1.2.3", " . "]) {
      expect(() => parseDecimal(bad, 2)).toThrow(MoneyError);
    }
  });
});

describe("priceToFixed", () => {
  it("keeps the shortest decimal form of an API price", () => {
    expect(priceToFixed(4.14)).toBe(414_000_000n);
    expect(priceToFixed(0.1 + 0.2)).toBe(30_000_000n);
  });
  it("handles exponent notation and rejects bad prices", () => {
    expect(priceToFixed(1e-7)).toBe(10n);
    expect(() => priceToFixed(Number.NaN)).toThrow(MoneyError);
    expect(() => priceToFixed(-1)).toThrow(MoneyError);
  });
});

describe("ringgit formatting", () => {
  it("splits whole and cents with grouping", () => {
    expect(ringgitParts(182670)).toEqual({ sign: "", whole: "1,826", cents: "70" });
    expect(ringgitParts(-1850n)).toEqual({ sign: "-", whole: "18", cents: "50" });
    expect(ringgitParts(5000, true).sign).toBe("+");
  });
  it("formats with and without the currency", () => {
    expect(formatRinggit(1850)).toBe("RM 18.50");
    expect(formatRinggit(-1850, { bare: true })).toBe("-18.50");
    expect(formatRinggit(5000, { signed: true })).toBe("+RM 50.00");
    expect(formatRinggit(0)).toBe("RM 0.00");
  });
  it("parses typed amounts", () => {
    expect(parseRinggit("18.5")).toBe(1850n);
    expect(parseRinggit("RM 1,200")).toBe(120000n);
    expect(() => parseRinggit("18.555")).toThrow(MoneyError);
    expect(() => parseRinggit("-5")).toThrow(MoneyError);
  });
  it("refuses unsafe JS numbers", () => {
    expect(() => formatRinggit(1.5)).toThrow(MoneyError);
  });
});

describe("formatUnits", () => {
  it("formats token base units", () => {
    expect(formatUnits(4_470_000n, 6, 2)).toBe("4.47");
    expect(formatUnits(1_234_567_891n, 6, 2)).toBe("1,234.57");
    expect(formatUnits(999_999n, 6, 2)).toBe("1.00");
    expect(formatUnits(5n, 0)).toBe("5");
  });
});

describe("conversions", () => {
  const rate = parseDecimal("4.14", 8);

  it("bills the café exactly in MYRC", () => {
    expect(senToMyrcBase(1850)).toBe(18_500_000n);
  });
  it("rounds the USD side up so the café is never short", () => {
    const usdc = senToUsdBase(1850, rate);
    // 18.50 / 4.14 = 4.468599... -> 4.468600 USDC
    expect(usdc).toBe(4_468_600n);
    expect(usdBaseToSen(usdc, rate)).toBeGreaterThanOrEqual(1850n);
  });
  it("rejects negative amounts and zero rates", () => {
    expect(() => senToMyrcBase(-1)).toThrow(MoneyError);
    expect(() => senToUsdBase(100, 0n)).toThrow(MoneyError);
  });
  it("computes bps and deviation", () => {
    expect(bpsOf(10_000n, 30)).toBe(30n);
    expect(deviationBps(101n, 100n)).toBe(100);
    expect(deviationBps(99n, 100n)).toBe(100);
    expect(() => bpsOf(1n, 10_001)).toThrow(MoneyError);
  });
  it("formats rates", () => {
    expect(formatRate(rate)).toBe("4.14");
    expect(formatRate(parseDecimal("4.1", 8))).toBe("4.10");
    expect(formatRate(parseDecimal("4", 8))).toBe("4.00");
  });
});
