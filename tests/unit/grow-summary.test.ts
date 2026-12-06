import { describe, expect, it } from "vitest";
import { rangeText, vaultCountText, vaultRateRange } from "@/components/grow/summary";
import { JUPITER_LEND_USDC, VAULTS } from "@/lib/yields";

const rows = [
  { slug: JUPITER_LEND_USDC, apyBps: 328, apy30dBps: 446 },
  { slug: "jupiter-lend-usdt", apyBps: 425, apy30dBps: 430 },
  { slug: "kamino-steakhouse-usdc", apyBps: 181, apy30dBps: 357 },
  { slug: "ondo-usdy", apyBps: 377, apy30dBps: 375 },
  { slug: "kamino-maple-usdc", apyBps: 9, apy30dBps: 346 },
  { slug: "kamino-rwa-usdc", apyBps: 612, apy30dBps: 660 },
];

describe("Grow home vault summary", () => {
  it("counts the real Explore list", () => {
    expect(vaultCountText()).toBe(`${VAULTS.length} Solana vaults`);
    expect(vaultCountText(1)).toBe("1 Solana vault");
  });

  it("spans the 30-day averages", () => {
    expect(vaultRateRange(rows)).toEqual({ lowBps: 346, highBps: 660 });
    expect(rangeText(vaultRateRange(rows))).toBe("3.46% to 6.60% a year");
  });

  it("uses today's rate when a vault has no 30-day average, and skips vaults with neither", () => {
    const some = [
      { slug: "jupiter-lend-usdt", apyBps: 425, apy30dBps: null },
      { slug: "kamino-rwa-usdc", apyBps: null, apy30dBps: null },
    ];
    expect(vaultRateRange(some)).toEqual({ lowBps: 425, highBps: 425 });
    expect(rangeText(vaultRateRange(some))).toBe("4.25% a year");
  });

  it("takes Jupiter Lend USDC's numbers from Earn when given", () => {
    const down = rows.map((r) => ({ ...r, apyBps: null, apy30dBps: null }));
    expect(vaultRateRange(down, { slug: JUPITER_LEND_USDC, avgBps: 447, todayBps: 325 })).toEqual({ lowBps: 447, highBps: 447 });
    expect(vaultRateRange(down, { slug: JUPITER_LEND_USDC, avgBps: null, todayBps: 325 })).toEqual({ lowBps: 325, highBps: 325 });
    // Earn with no numbers leaves DeFiLlama's in place.
    expect(vaultRateRange(rows, { slug: JUPITER_LEND_USDC, avgBps: null, todayBps: null })).toEqual({ lowBps: 346, highBps: 660 });
  });

  it("ignores rows that aren't in the list and numbers that aren't rates", () => {
    expect(vaultRateRange([{ slug: "made-up", apyBps: 9999, apy30dBps: 9999 }])).toBeNull();
    expect(vaultRateRange([{ slug: "ondo-usdy", apyBps: Number.NaN, apy30dBps: -5 }])).toBeNull();
  });

  it("says unavailable rather than inventing a range", () => {
    expect(rangeText(null)).toBe("rates unavailable right now");
  });
});
