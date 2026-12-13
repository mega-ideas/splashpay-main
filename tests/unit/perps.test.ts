import { describe, expect, it } from "vitest";
import {
  MIN_CUSTODY_BYTES,
  PERP_MARKETS,
  capUsedBps,
  decodeCustody,
  formatBpsPct,
  formatHourlyRate,
  formatUsdShort,
  formatUsdWhole,
  formatYearlyRate,
  hourlyRatePct1e8,
  longShareBps,
  marketFrom,
  utilization,
  yearlyRateBps,
  type JumpRate,
} from "@/lib/perps";

// The figures below are the SOL custody account as mainnet returned it on
// 14 Dec 2026 (account 7xS2gz2b…, owned by the Perpetuals program). Keeping a
// real account as the fixture is the point: if an offset drifts, the decoded
// numbers stop looking like a pool and the test says so.
const SOL = {
  decimals: 9,
  maxLeverage: 5_000_000n,
  maxGlobalLongSizes: 200_000_000_000_000n,
  maxGlobalShortSizes: 80_000_000_000_000n,
  owned: 4_794_026_616_342_763n,
  locked: 396_388_229_040_612n,
  guaranteedUsd: 17_671_479_601_983n,
  globalShortSizes: 5_288_490_944_716n,
  globalShortAveragePrices: 60_557_412n,
  lastUpdate: 1_797_179_401n,
  jump: { minRateBps: 1_000n, targetRateBps: 3_500n, maxRateBps: 15_000n, targetUtilization: 800_000_000n } satisfies JumpRate,
};

/** Lay the fixture out at the documented offsets, as the chain does. */
function custodyBytes(v: typeof SOL = SOL): Uint8Array {
  const b = Buffer.alloc(2000);
  b.writeUInt8(v.decimals, 104);
  b.writeBigUInt64LE(v.maxLeverage, 175);
  b.writeBigUInt64LE(v.maxGlobalLongSizes, 183);
  b.writeBigUInt64LE(v.maxGlobalShortSizes, 191);
  b.writeBigUInt64LE(v.owned, 222);
  b.writeBigUInt64LE(v.locked, 230);
  b.writeBigUInt64LE(v.guaranteedUsd, 238);
  b.writeBigUInt64LE(v.globalShortSizes, 246);
  b.writeBigUInt64LE(v.globalShortAveragePrices, 254);
  b.writeBigInt64LE(v.lastUpdate, 278);
  b.writeBigUInt64LE(v.jump.minRateBps, 352);
  b.writeBigUInt64LE(v.jump.maxRateBps, 360);
  b.writeBigUInt64LE(v.jump.targetRateBps, 368);
  b.writeBigUInt64LE(v.jump.targetUtilization, 376);
  return b;
}

describe("markets", () => {
  it("lists the three Jupiter trades, each with its own custody", () => {
    expect(PERP_MARKETS.map((m) => m.symbol)).toEqual(["SOL", "ETH", "BTC"]);
    const custodies = new Set(PERP_MARKETS.map((m) => m.custody));
    expect(custodies.size).toBe(3);
    // Collateral custodies (USDC, USDT, JupUSD) are not markets.
    const symbols: string[] = PERP_MARKETS.map((m) => m.symbol);
    for (const collateral of ["USDC", "USDT", "JupUSD"]) expect(symbols).not.toContain(collateral);
  });
});

describe("decodeCustody", () => {
  it("reads every field the screen shows, at the documented offsets", () => {
    const c = decodeCustody(custodyBytes());
    expect(c.decimals).toBe(9);
    expect(c.owned).toBe(SOL.owned);
    expect(c.locked).toBe(SOL.locked);
    expect(c.guaranteedUsd).toBe(SOL.guaranteedUsd);
    expect(c.globalShortSizes).toBe(SOL.globalShortSizes);
    expect(c.globalShortAveragePrices).toBe(SOL.globalShortAveragePrices);
    expect(c.maxGlobalLongSizes).toBe(SOL.maxGlobalLongSizes);
    expect(c.maxGlobalShortSizes).toBe(SOL.maxGlobalShortSizes);
    expect(c.maxLeverage).toBe(SOL.maxLeverage);
    expect(c.lastUpdate).toBe(SOL.lastUpdate);
    expect(c.jump).toEqual(SOL.jump);
  });

  it("decodes the pool's own token amounts to something the JLP pool could hold", () => {
    const c = decodeCustody(custodyBytes());
    // 4.79m SOL owned, 396k locked - the pool, not a stray account.
    expect(Number(c.owned / 10n ** 9n)).toBeCloseTo(4_794_026, -1);
    expect(Number(c.locked / 10n ** 9n)).toBeCloseTo(396_388, -1);
  });

  it("refuses an account too short to hold the fields", () => {
    expect(() => decodeCustody(new Uint8Array(MIN_CUSTODY_BYTES - 1))).toThrow(/too short/);
    expect(() => decodeCustody(new Uint8Array(MIN_CUSTODY_BYTES))).not.toThrow();
  });

  it("reads a negative lastUpdate as signed, not as a huge positive", () => {
    const b = Buffer.from(custodyBytes());
    b.writeBigInt64LE(-1n, 278);
    expect(decodeCustody(b).lastUpdate).toBe(-1n);
  });
});

describe("utilization", () => {
  it("is locked over owned, out of 1e9", () => {
    expect(utilization(SOL.owned, SOL.locked)).toBe(82_683_777n);
    expect(utilization(1_000n, 500n)).toBe(500_000_000n);
    expect(utilization(1_000n, 1_000n)).toBe(1_000_000_000n);
  });

  it("is zero when either side is zero, as Jupiter's formula says", () => {
    expect(utilization(0n, 500n)).toBe(0n);
    expect(utilization(1_000n, 0n)).toBe(0n);
  });

  it("never exceeds 100%, even if locked somehow passes owned", () => {
    expect(utilization(1_000n, 5_000n)).toBe(1_000_000_000n);
  });
});

describe("yearlyRateBps", () => {
  const { jump } = SOL;

  it("is the minimum at no utilisation and the target at the kink", () => {
    expect(yearlyRateBps(0n, jump)).toBe(1_000n);
    expect(yearlyRateBps(800_000_000n, jump)).toBe(3_500n);
  });

  it("rises gently along the first leg", () => {
    // Half way to the 80% kink is half way from 10% to 35%.
    expect(yearlyRateBps(400_000_000n, jump)).toBe(2_250n);
    expect(yearlyRateBps(utilization(SOL.owned, SOL.locked), jump)).toBe(1_258n);
  });

  it("rises steeply above the kink and tops out at the maximum", () => {
    expect(yearlyRateBps(900_000_000n, jump)).toBe(9_250n);
    expect(yearlyRateBps(1_000_000_000n, jump)).toBe(15_000n);
  });

  it("is monotonic across the whole curve", () => {
    let last = -1n;
    for (let u = 0n; u <= 1_000_000_000n; u += 25_000_000n) {
      const r = yearlyRateBps(u, jump);
      expect(r).toBeGreaterThanOrEqual(last);
      last = r;
    }
  });

  it("does not divide by zero on a degenerate curve", () => {
    expect(yearlyRateBps(0n, { ...jump, targetUtilization: 0n })).toBe(1_000n);
    expect(yearlyRateBps(1_000_000_000n, { ...jump, targetUtilization: 1_000_000_000n })).toBe(3_500n);
  });
});

describe("the hourly borrow rate", () => {
  it("is the yearly rate over 8,760 hours", () => {
    expect(hourlyRatePct1e8(1_258n)).toBe(143_607n);
    // 8,760 bps a year is exactly 1 bp an hour, which is 0.01%.
    expect(hourlyRatePct1e8(8_760n)).toBe(1_000_000n);
    expect(formatHourlyRate(1_000_000n)).toBe("0.0100%");
  });

  it("formats to four decimals, which is the scale these rates live at", () => {
    expect(formatHourlyRate(hourlyRatePct1e8(1_258n))).toBe("0.0014%");
    expect(formatHourlyRate(0n)).toBe("0.0000%");
    expect(formatHourlyRate(123_456_789n)).toBe("1.2345%");
  });

  it("matches Jupiter's worked example to the digit it shows", () => {
    // Their example header reads 0.0016% / hour; that is a yearly rate of
    // about 14%, which the curve gives at roughly a quarter utilisation.
    const yearly = yearlyRateBps(140_000_000n, SOL.jump);
    expect(formatHourlyRate(hourlyRatePct1e8(yearly))).toBe("0.0016%");
  });

  it("prints the yearly rate to one decimal", () => {
    expect(formatYearlyRate(1_258n)).toBe("12.5%");
    expect(formatYearlyRate(15_000n)).toBe("150.0%");
  });
});

describe("open interest", () => {
  it("splits the two sides by share, not by netting them", () => {
    expect(longShareBps(SOL.guaranteedUsd, SOL.globalShortSizes)).toBe(7_696n);
    expect(longShareBps(100n, 100n)).toBe(5_000n);
    expect(longShareBps(100n, 0n)).toBe(10_000n);
    expect(longShareBps(0n, 100n)).toBe(0n);
  });

  it("calls an empty market even rather than guessing a side", () => {
    expect(longShareBps(0n, 0n)).toBe(5_000n);
  });

  it("says how much of a side's cap is used, and never over 100%", () => {
    expect(capUsedBps(SOL.guaranteedUsd, SOL.maxGlobalLongSizes)).toBe(883n);
    expect(capUsedBps(50n, 100n)).toBe(5_000n);
    expect(capUsedBps(200n, 100n)).toBe(10_000n);
    expect(capUsedBps(100n, 0n)).toBe(0n);
  });
});

describe("marketFrom", () => {
  const m = PERP_MARKETS[0];

  it("turns the SOL custody into the numbers on the card", () => {
    const r = marketFrom(m, decodeCustody(custodyBytes()));
    expect(r.symbol).toBe("SOL");
    expect(r.longUsd).toBe(17_671_479);
    expect(r.shortUsd).toBe(5_288_490);
    expect(r.longCapUsd).toBe(200_000_000);
    expect(r.shortCapUsd).toBe(80_000_000);
    expect(r.longShareBps).toBe(7_696);
    expect(r.utilizationBps).toBe(826);
    expect(r.yearlyRateBps).toBe(1_258);
    expect(r.hourlyRatePct1e8).toBe(143_607);
    expect(r.maxLeverageX).toBe(500);
    expect(r.shortAvgPriceUsd).toBe(60);
    expect(r.updatedAt).toBe("2026-12-13T16:30:01.000Z");
  });

  it("leaves updatedAt null when the pool has never written one", () => {
    const b = Buffer.from(custodyBytes());
    b.writeBigInt64LE(0n, 278);
    expect(marketFrom(m, decodeCustody(b)).updatedAt).toBeNull();
  });

  it("survives an empty custody without dividing by zero", () => {
    const r = marketFrom(m, decodeCustody(new Uint8Array(MIN_CUSTODY_BYTES)));
    expect(r.longUsd).toBe(0);
    expect(r.shortUsd).toBe(0);
    expect(r.utilizationBps).toBe(0);
    expect(r.longShareBps).toBe(5_000);
    expect(r.maxLeverageX).toBe(0);
  });
});

describe("formatting", () => {
  it("shortens open interest the way a trader reads it", () => {
    expect(formatUsdShort(17_671_479)).toBe("$17.7m");
    expect(formatUsdShort(842_000)).toBe("$842k");
    expect(formatUsdShort(520)).toBe("$520");
    expect(formatUsdShort(2_400_000_000)).toBe("$2.4b");
    expect(formatUsdShort(0)).toBe("$0");
  });

  it("refuses to print a number it was not given", () => {
    expect(formatUsdShort(Number.NaN)).toBe("—");
    expect(formatUsdShort(-1)).toBe("—");
  });

  it("prints a whole-dollar price with separators and no cents", () => {
    expect(formatUsdWhole(50_166.43)).toBe("$50,166");
    expect(formatUsdWhole(1_475.52)).toBe("$1,476");
    expect(formatUsdWhole(60.55)).toBe("$61");
    expect(formatUsdWhole(999)).toBe("$999");
    expect(formatUsdWhole(1_000_000)).toBe("$1,000,000");
    expect(formatUsdWhole(0)).toBe("$0");
    expect(formatUsdWhole(Number.NaN)).toBe("—");
  });

  it("prints basis points as a percent", () => {
    expect(formatBpsPct(826)).toBe("8.3%");
    expect(formatBpsPct(10_000)).toBe("100.0%");
  });
});
