import { describe, expect, it } from "vitest";
import {
  CG_VS,
  CURRENCY_DECIMALS,
  CURRENCY_NAME,
  CURRENCY_SYMBOL,
  CurrencyError,
  DISPLAY_CURRENCIES,
  FX_SCALE,
  currencyForLocale,
  formatDisplay,
  formatDisplayMinor,
  isDisplayCurrency,
  senToDisplayMinor,
} from "@/lib/currency";

// RM 4.20 to the US dollar, which is roughly where it sat in Dec 2026.
const MYR = 420_000_000n;

describe("the currency list", () => {
  it("gives every currency a symbol, a name, a decimal count and a CoinGecko code", () => {
    for (const c of DISPLAY_CURRENCIES) {
      expect(CURRENCY_SYMBOL[c], c).toBeTruthy();
      expect(CURRENCY_NAME[c], c).toBeTruthy();
      expect(CURRENCY_DECIMALS[c], c).toBeTypeOf("number");
      expect(CG_VS[c], c).toMatch(/^[a-z]{3}$/);
    }
  });

  it("holds the twelve the spec asks for, with no repeats", () => {
    expect(DISPLAY_CURRENCIES).toHaveLength(12);
    expect(new Set(DISPLAY_CURRENCIES).size).toBe(12);
  });

  it("only accepts codes it knows", () => {
    expect(isDisplayCurrency("MYR")).toBe(true);
    expect(isDisplayCurrency("myr")).toBe(false);
    expect(isDisplayCurrency("JPY")).toBe(false);
    expect(isDisplayCurrency(null)).toBe(false);
  });
});

describe("sen into a display currency", () => {
  it("leaves ringgit alone, because the ledger is already ringgit", () => {
    // Same rate on both sides of the pivot: the number must come back whole.
    expect(senToDisplayMinor(123_45n, MYR, MYR, "MYR")).toBe(123_45n);
    expect(senToDisplayMinor(1n, MYR, MYR, "MYR")).toBe(1n);
  });

  it("turns RM 4.20 into about one dollar", () => {
    expect(senToDisplayMinor(420n, MYR, FX_SCALE, "USD")).toBe(100n);
  });

  it("drops the decimals for rupiah rather than inventing them", () => {
    // 1 USDC = Rp 16,000. RM 4.20 is $1, so it is Rp 16,000 -> 16000 minor
    // units, because rupiah is shown at zero decimals.
    const idr = 16_000n * FX_SCALE;
    expect(senToDisplayMinor(420n, MYR, idr, "IDR")).toBe(16_000n);
    expect(CURRENCY_DECIMALS.IDR).toBe(0);
  });

  it("does the same for dong, where the numbers are larger still", () => {
    const vnd = 25_000n * FX_SCALE;
    expect(senToDisplayMinor(420n, MYR, vnd, "VND")).toBe(25_000n);
  });

  it("truncates instead of rounding up, so a balance never overstates itself", () => {
    // RM 0.01 at 4.20/USD is $0.00238 -> 0 cents, not 1.
    expect(senToDisplayMinor(1n, MYR, FX_SCALE, "USD")).toBe(0n);
    // RM 4.19 is $0.9976 -> 99 cents, not 100.
    expect(senToDisplayMinor(419n, MYR, FX_SCALE, "USD")).toBe(99n);
  });

  it("truncates towards zero for a negative amount too", () => {
    expect(senToDisplayMinor(-419n, MYR, FX_SCALE, "USD")).toBe(-99n);
    expect(senToDisplayMinor(-1n, MYR, FX_SCALE, "USD")).toBe(0n);
  });

  it("refuses a rate that cannot be used", () => {
    expect(() => senToDisplayMinor(100n, 0n, FX_SCALE, "USD")).toThrow(CurrencyError);
    expect(() => senToDisplayMinor(100n, MYR, 0n, "USD")).toThrow(CurrencyError);
    expect(() => senToDisplayMinor(100n, -1n, FX_SCALE, "USD")).toThrow(CurrencyError);
  });

  it("handles a big balance without losing precision to floats", () => {
    // RM 10,000,000.00 at 4.20 is US$ 2,380,952.38 (truncated).
    expect(senToDisplayMinor(1_000_000_000n, MYR, FX_SCALE, "USD")).toBe(238_095_238n);
  });
});

describe("reading an amount", () => {
  it("groups thousands and keeps the currency's decimals", () => {
    expect(formatDisplayMinor(1_234_567n, "USD")).toBe("12,345.67");
    expect(formatDisplayMinor(16_000n, "IDR")).toBe("16,000");
    expect(formatDisplayMinor(5n, "USD")).toBe("0.05");
    expect(formatDisplayMinor(0n, "USD")).toBe("0.00");
    expect(formatDisplayMinor(0n, "VND")).toBe("0");
  });

  it("keeps the minus sign in front of the symbol-less number", () => {
    expect(formatDisplayMinor(-1_234_567n, "USD")).toBe("-12,345.67");
  });

  it("puts the symbol people recognise in front", () => {
    expect(formatDisplay(1_234_567n, "USD")).toBe("US$ 12,345.67");
    expect(formatDisplay(123_45n, "MYR")).toBe("RM 123.45");
    expect(formatDisplay(16_000n, "IDR")).toBe("Rp 16,000");
  });
});

describe("picking a currency from the browser's locale", () => {
  it("reads the region, not the language", () => {
    expect(currencyForLocale("en-MY")).toBe("MYR");
    expect(currencyForLocale("ms-SG")).toBe("SGD");
    expect(currencyForLocale("en-US")).toBe("USD");
    expect(currencyForLocale("de-DE")).toBe("EUR");
    expect(currencyForLocale("en-NG")).toBe("NGN");
  });

  it("finds the region in a longer tag", () => {
    expect(currencyForLocale("zh-Hans-SG")).toBe("SGD");
    expect(currencyForLocale("en-Latn-MY")).toBe("MYR");
  });

  it("falls back to dollars, which is what the wallet holds anyway", () => {
    expect(currencyForLocale("en")).toBe("USD");
    expect(currencyForLocale("ja-JP")).toBe("USD");
    expect(currencyForLocale("")).toBe("USD");
    expect(currencyForLocale(null)).toBe("USD");
    expect(currencyForLocale(undefined)).toBe("USD");
  });
});
