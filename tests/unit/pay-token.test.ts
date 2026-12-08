import { describe, expect, it } from "vitest";
import {
  canAfford,
  formatMytDateTime,
  formatMytTime,
  formatRateMicro,
  formatUnitsCeil,
  isPaySymbol,
  isTakeaway,
  MYRC_PAR_RATE_MICRO,
  payerSpent,
  rateLine,
  rateMicroFromFixed,
  shopListingCheck,
  tableLabel,
} from "@/lib/orders/pay";

describe("pay rates", () => {
  it("turns a 1e8 CoinGecko rate into millionths, rounding half up", () => {
    expect(rateMicroFromFixed(419_000_000n)).toBe(4_190_000n);
    expect(rateMicroFromFixed(414_325_050n)).toBe(4_143_251n);
    expect(rateMicroFromFixed(414_325_049n)).toBe(4_143_250n);
    expect(() => rateMicroFromFixed(0n)).toThrow();
  });
  it("MYRC is at par", () => {
    expect(MYRC_PAR_RATE_MICRO).toBe(1_000_000n);
    expect(rateLine("MYRC", MYRC_PAR_RATE_MICRO)).toBe("1 MYRC = RM 1.000");
  });
  it("formats rates for people", () => {
    expect(formatRateMicro(4_190_000n)).toBe("4.19");
    expect(formatRateMicro(4_143_251n)).toBe("4.1433");
    expect(formatRateMicro(4_000_000n)).toBe("4.00");
    expect(rateLine("USDC", 4_140_000n)).toBe("1 USDC = RM 4.14");
  });
  it("knows the pay tokens", () => {
    expect(isPaySymbol("MYRC")).toBe(true);
    expect(isPaySymbol("USDC")).toBe(true);
    expect(isPaySymbol("USDT")).toBe(false);
    expect(isPaySymbol(undefined)).toBe(false);
  });
});

describe("canAfford", () => {
  it("compares base units exactly", () => {
    expect(canAfford(18_500_000n, 18_500_000n)).toBe(true);
    expect(canAfford(18_499_999n, 18_500_000n)).toBe(false);
  });
  it("doesn't block when the balance isn't known yet", () => {
    expect(canAfford(null, 1n)).toBe(true);
  });
});

describe("payerSpent", () => {
  const payer = "Payer1111111111111111111111111111111111111";
  const shop = "Shop11111111111111111111111111111111111111";
  const row = (accountIndex: number, mint: string, owner: string, amount: string) => ({ accountIndex, mint, owner, uiTokenAmount: { amount } });
  it("is what left the payer's account of that mint", () => {
    const observed = {
      preTokenBalances: [row(1, "USDC", payer, "25000000"), row(2, "MYRC", shop, "0")],
      postTokenBalances: [row(1, "USDC", payer, "20531000"), row(2, "MYRC", shop, "18500000")],
    };
    expect(payerSpent(observed, payer, "USDC")).toBe(4_469_000n);
    expect(payerSpent(observed, payer, "MYRC")).toBeNull();
  });
  it("counts a closed account as emptied", () => {
    expect(payerSpent({ preTokenBalances: [row(1, "MYRC", payer, "18500000")], postTokenBalances: [] }, payer, "MYRC")).toBe(18_500_000n);
  });
  it("ignores other owners and non-decreases", () => {
    expect(payerSpent({ preTokenBalances: [row(1, "MYRC", shop, "5")], postTokenBalances: [row(1, "MYRC", shop, "1")] }, payer, "MYRC")).toBeNull();
    expect(payerSpent({ preTokenBalances: [row(1, "MYRC", payer, "5")], postTokenBalances: [row(1, "MYRC", payer, "9")] }, payer, "MYRC")).toBeNull();
  });
});

describe("tables", () => {
  it("labels takeaway orders", () => {
    expect(tableLabel("7")).toBe("Table 7");
    expect(tableLabel("takeaway")).toBe("Takeaway");
    expect(tableLabel("Takeaway")).toBe("Takeaway");
    expect(isTakeaway("A3")).toBe(false);
  });
});

describe("Malaysia time", () => {
  it("formats in UTC+8 the same everywhere", () => {
    expect(formatMytTime("2026-12-04T01:10:00Z")).toBe("9:10 am");
    expect(formatMytTime("2026-12-04T04:05:00Z")).toBe("12:05 pm");
    expect(formatMytTime("2026-12-03T16:00:00Z")).toBe("12:00 am");
    expect(formatMytDateTime("2026-12-04T01:10:00Z")).toBe("4 Dec 2026, 9:10 am");
    expect(formatMytDateTime("2026-12-31T17:30:00Z")).toBe("1 Jan 2027, 1:30 am");
    expect(formatMytTime("nope")).toBe("");
  });
});

describe("shopListingCheck", () => {
  const W = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
  it("passes only when the listing's wallet is the one on file and live", () => {
    expect(shopListingCheck({ settlementWallet: W, status: "live" }, W)).toEqual({ ok: true, detail: "Shop wallet matches Splashz Menus listing" });
    expect(shopListingCheck({ settlementWallet: "Other111111111111111111111111111111111111111", status: "live" }, W).ok).toBe(false);
    expect(shopListingCheck({ settlementWallet: W, status: "suspended" }, W).ok).toBe(false);
    expect(shopListingCheck(null, W).ok).toBe(false);
  });
});

describe("formatUnitsCeil", () => {
  it("never understates an upper bound", () => {
    expect(formatUnitsCeil(4_471_201n, 6)).toBe("4.48");
    expect(formatUnitsCeil(4_470_000n, 6)).toBe("4.47");
    expect(formatUnitsCeil(4_470_001n, 6)).toBe("4.48");
    expect(formatUnitsCeil(1_234n, 2, 2)).toBe("12.34");
  });
});
