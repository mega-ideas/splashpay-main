import { describe, expect, it } from "vitest";
import { rangeText, vaultCountText, vaultRateRange } from "@/components/grow/summary";
import { JUPITER_LEND_USDC, VAULTS } from "@/lib/yields";

// Since round 1 (11 Dec 2026) the list is Jupiter Lend USDC alone: rows for
// vaults that were cut (Kamino, Ondo) must be ignored, not counted.
const rows = [
  { slug: JUPITER_LEND_USDC, apyBps: 328, apy30dBps: 446 },
  { slug: "kamino-rwa-usdc", apyBps: 612, apy30dBps: 660 },
];

describe("Grow home vault summary", () => {
  it("counts the real Explore list: one vault", () => {
    expect(VAULTS).toHaveLength(1);
    expect(vaultCountText()).toBe("1 Solana vault");
    expect(vaultCountText(2)).toBe("2 Solana vaults");
  });

  it("uses only listed vaults' 30-day averages", () => {
    expect(vaultRateRange(rows)).toEqual({ lowBps: 446, highBps: 446 });
    expect(rangeText(vaultRateRange(rows))).toBe("4.46% a year");
  });

  it("uses today's rate when the vault has no 30-day average, and nothing when it has neither", () => {
    expect(vaultRateRange([{ slug: JUPITER_LEND_USDC, apyBps: 425, apy30dBps: null }])).toEqual({ lowBps: 425, highBps: 425 });
    expect(rangeText(vaultRateRange([{ slug: JUPITER_LEND_USDC, apyBps: 425, apy30dBps: null }]))).toBe("4.25% a year");
    expect(vaultRateRange([{ slug: JUPITER_LEND_USDC, apyBps: null, apy30dBps: null }])).toBeNull();
  });

  it("takes Jupiter Lend USDC's numbers from Earn when given", () => {
    const down = rows.map((r) => ({ ...r, apyBps: null, apy30dBps: null }));
    expect(vaultRateRange(down, { slug: JUPITER_LEND_USDC, avgBps: 447, todayBps: 325 })).toEqual({ lowBps: 447, highBps: 447 });
    expect(vaultRateRange(down, { slug: JUPITER_LEND_USDC, avgBps: null, todayBps: 325 })).toEqual({ lowBps: 325, highBps: 325 });
    // Earn with no numbers leaves DeFiLlama's in place.
    expect(vaultRateRange(rows, { slug: JUPITER_LEND_USDC, avgBps: null, todayBps: null })).toEqual({ lowBps: 446, highBps: 446 });
  });

  it("ignores rows that aren't in the list and numbers that aren't rates", () => {
    expect(vaultRateRange([{ slug: "made-up", apyBps: 9999, apy30dBps: 9999 }])).toBeNull();
    expect(vaultRateRange([{ slug: "kamino-rwa-usdc", apyBps: 612, apy30dBps: 660 }])).toBeNull();
    expect(vaultRateRange([{ slug: JUPITER_LEND_USDC, apyBps: Number.NaN, apy30dBps: -5 }])).toBeNull();
  });

  it("says unavailable rather than inventing a range", () => {
    expect(rangeText(null)).toBe("rates unavailable right now");
  });
});
