import { describe, expect, it } from "vitest";
import {
  PROGRAMS,
  chanceBps,
  modelCycle,
  periodYieldCents,
  programById,
  rewardTier,
  rewardsCents,
  saverShareCents,
  timeWeight,
  waterfall,
} from "@/lib/save-win";

/**
 * The figures the strategy paper publishes (13 Dec 2026, pages 19-26). It
 * rounds to the nearest cent; this module floors, because a rounding residual
 * must never be invented in a user's favour. So the paper's numbers are the
 * reference and a one-cent gap below them is the correct answer, not a bug -
 * every assertion against the paper allows exactly that gap and no more.
 */
const within1Cent = (ours: number, paperDollars: number) => {
  const paper = Math.round(paperDollars * 100);
  expect(ours).toBeLessThanOrEqual(paper);
  expect(paper - ours).toBeLessThanOrEqual(1);
};

const APY7 = 700; // 7%, the paper's modelling assumption.

describe("periodYieldCents", () => {
  it("matches the paper's weekly gross across its whole TVL table", () => {
    const table: Array<[number, number]> = [
      [100_000, 129.84],
      [300_000, 389.52],
      [500_000, 649.2],
      [1_000_000, 1_298.41],
      [3_000_000, 3_895.22],
      [5_000_000, 6_492.03],
      [10_000_000, 12_984.05],
      [50_000_000, 64_920.27],
    ];
    for (const [tvl, weekly] of table) within1Cent(periodYieldCents(tvl * 100, APY7, 7), weekly);
  });

  it("matches the paper's APY sensitivity at $300,000", () => {
    within1Cent(periodYieldCents(300_000_00, 495, 1), 39.71);
    within1Cent(periodYieldCents(300_000_00, 495, 7), 278.1);
    within1Cent(periodYieldCents(300_000_00, 495, 30), 1_193.67);
    within1Cent(periodYieldCents(300_000_00, APY7, 1), 55.62);
    within1Cent(periodYieldCents(300_000_00, APY7, 30), 1_672.94);
    within1Cent(periodYieldCents(300_000_00, 900, 30), 2_132.47);
  });

  it("is the economic correction the paper insists on: $100k at 7% is $129 a week, not $7,000", () => {
    expect(periodYieldCents(100_000_00, APY7, 7)).toBeLessThan(130_00);
  });

  it("returns whole cents, never a fraction", () => {
    const v = periodYieldCents(333_333_33, 723, 11);
    expect(Number.isInteger(v)).toBe(true);
  });

  it("is zero for an empty pool, a zero rate or a zero period", () => {
    expect(periodYieldCents(0, APY7, 7)).toBe(0);
    expect(periodYieldCents(300_000_00, 0, 7)).toBe(0);
    expect(periodYieldCents(300_000_00, APY7, 0)).toBe(0);
    expect(periodYieldCents(-1, APY7, 7)).toBe(0);
  });

  it("grows with the period and with the rate", () => {
    expect(periodYieldCents(300_000_00, APY7, 30)).toBeGreaterThan(periodYieldCents(300_000_00, APY7, 7));
    expect(periodYieldCents(300_000_00, 900, 7)).toBeGreaterThan(periodYieldCents(300_000_00, APY7, 7));
  });
});

describe("waterfall", () => {
  it("splits 60/30/5/5 and loses nothing: the four shares add back to the whole", () => {
    for (const gross of [1, 7, 99, 38_952, 1_000_00, 6_492_02, 64_920_26]) {
      const w = waterfall(gross);
      expect(w.saversCents + w.rewardsCents + w.protocolCents + w.reserveCents).toBe(gross);
    }
  });

  it("matches the paper's $300,000 weekly cycle", () => {
    const w = waterfall(periodYieldCents(300_000_00, APY7, 7));
    within1Cent(w.saversCents, 233.71);
    within1Cent(w.rewardsCents, 116.86);
    within1Cent(w.protocolCents, 19.48);
  });

  it("matches the paper's $10,000 allocation example", () => {
    const w = waterfall(10_000_00);
    expect(w.saversCents).toBe(6_000_00);
    expect(w.rewardsCents).toBe(3_000_00);
    expect(w.protocolCents).toBe(500_00);
    expect(w.reserveCents).toBe(500_00);
  });

  it("gives the rounding residual to the reserve, never to the protocol or a saver", () => {
    // 7 cents: savers 4, rewards 2, protocol 0, so 1 cent is left over.
    const w = waterfall(7);
    expect(w.saversCents).toBe(4);
    expect(w.rewardsCents).toBe(2);
    expect(w.protocolCents).toBe(0);
    expect(w.reserveCents).toBe(1);
  });

  it("pays nobody, and charges no fee, when the cycle made nothing", () => {
    for (const bad of [0, -1, -500_00]) {
      expect(waterfall(bad)).toEqual({ saversCents: 0, rewardsCents: 0, protocolCents: 0, reserveCents: 0 });
    }
  });

  it("always gives savers twice what the draw gets", () => {
    const w = waterfall(1_000_00);
    expect(w.saversCents).toBe(w.rewardsCents * 2);
  });
});

describe("rewardTier", () => {
  it("runs no draw under $100 and carries the budget forward", () => {
    expect(rewardTier(0).recipients).toBe(0);
    expect(rewardTier(99_99).recipients).toBe(0);
    expect(rewardsCents(99_99)).toEqual({ awards: [], carryForwardCents: 99_99 });
  });

  it("follows the paper's tiers at each boundary", () => {
    expect(rewardTier(100_00).recipients).toBe(3);
    expect(rewardTier(249_99).recipients).toBe(3);
    expect(rewardTier(250_00).recipients).toBe(5);
    expect(rewardTier(999_99).recipients).toBe(5);
    expect(rewardTier(1_000_00).recipients).toBe(10);
    expect(rewardTier(4_999_99).recipients).toBe(10);
    expect(rewardTier(5_000_00).recipients).toBe(20);
    expect(rewardTier(20_000_00).recipients).toBe(50);
  });

  it("publishes no split for the two tiers the paper leaves under review", () => {
    expect(rewardTier(5_000_00).splitBps).toBeNull();
    expect(rewardTier(20_000_00).splitBps).toBeNull();
    expect(rewardsCents(5_000_00).awards).toEqual([]);
    // An undecided tier carries its whole budget forward rather than guessing.
    expect(rewardsCents(5_000_00).carryForwardCents).toBe(5_000_00);
  });

  it("has every published split adding to exactly 100%", () => {
    for (const budget of [100_00, 250_00, 1_000_00]) {
      const bps = rewardTier(budget).splitBps!;
      expect(bps.reduce((a, b) => a + b, 0)).toBe(10_000);
      expect(bps.length).toBe(rewardTier(budget).recipients);
    }
  });

  it("orders every published split largest first", () => {
    for (const budget of [100_00, 250_00, 1_000_00]) {
      const bps = [...rewardTier(budget).splitBps!];
      expect(bps).toEqual([...bps].sort((a, b) => b - a));
    }
  });
});

describe("rewardsCents", () => {
  it("matches the paper's scenario A: $116.86 budget becomes $58.43, $35.06, $23.37", () => {
    const { awards } = rewardsCents(116_86);
    expect(awards).toHaveLength(3);
    within1Cent(awards[0]!, 58.43);
    within1Cent(awards[1]!, 35.06);
    within1Cent(awards[2]!, 23.37);
  });

  it("matches the paper's scenario B: $1,947.61 becomes one $779.04, four $194.76, five $77.90", () => {
    const { awards } = rewardsCents(1_947_61);
    expect(awards).toHaveLength(10);
    within1Cent(awards[0]!, 779.04);
    for (const a of awards.slice(1, 5)) within1Cent(a, 194.76);
    for (const a of awards.slice(5)) within1Cent(a, 77.9);
  });

  it("never pays out more than the budget, and carries the remainder forward", () => {
    for (const budget of [100_00, 123_45, 777_77, 1_000_01, 4_999_99]) {
      const { awards, carryForwardCents } = rewardsCents(budget);
      const paid = awards.reduce((a, b) => a + b, 0);
      expect(paid).toBeLessThanOrEqual(budget);
      expect(paid + carryForwardCents).toBe(budget);
      expect(carryForwardCents).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("timeWeight", () => {
  it("matches the paper's worked example", () => {
    const week = 7 * 86_400;
    expect(timeWeight(1_000_00, week, week)).toBe(1_000_00);
    expect(timeWeight(1_000_00, 3.5 * 86_400, week)).toBe(500_00);
    expect(timeWeight(7_000_00, 86_400, week)).toBe(1_000_00);
    expect(timeWeight(200_00, week, week)).toBe(200_00);
  });

  it("caps held time at the cycle, so an older deposit is not worth more than a full one", () => {
    const week = 7 * 86_400;
    expect(timeWeight(1_000_00, week * 50, week)).toBe(1_000_00);
  });

  it("makes a last-minute balance spike nearly worthless", () => {
    const week = 7 * 86_400;
    // $50,000 parked for a minute loses to $200 held all week.
    expect(timeWeight(50_000_00, 60, week)).toBeLessThan(timeWeight(200_00, week, week));
  });

  it("is zero for a zero amount, zero time or a zero cycle", () => {
    expect(timeWeight(0, 100, 100)).toBe(0);
    expect(timeWeight(100, 0, 100)).toBe(0);
    expect(timeWeight(100, 100, 0)).toBe(0);
  });
});

describe("saverShareCents", () => {
  it("matches the paper's fairness table at $300,000 and 7%", () => {
    const pool = waterfall(periodYieldCents(300_000_00, APY7, 7)).saversCents;
    const total = 300_000_00;
    within1Cent(saverShareCents(50_00, total, pool), 0.04);
    within1Cent(saverShareCents(200_00, total, pool), 0.16);
    within1Cent(saverShareCents(500_00, total, pool), 0.39);
    within1Cent(saverShareCents(1_000_00, total, pool), 0.78);
    within1Cent(saverShareCents(5_000_00, total, pool), 3.9);
    within1Cent(saverShareCents(10_000_00, total, pool), 7.79);
  });

  it("never hands out more than the pool holds", () => {
    const pool = 233_71;
    const total = 300_000_00;
    const weights = [50_00, 200_00, 1_000_00, 10_000_00, 288_750_00];
    const paid = weights.reduce((a, w) => a + saverShareCents(w, total, pool), 0);
    expect(paid).toBeLessThanOrEqual(pool);
  });

  it("gives the whole pool to a lone saver who holds every unit of weight", () => {
    expect(saverShareCents(1_000_00, 1_000_00, 500_00)).toBe(500_00);
  });

  it("pays nothing on a nonsense weight rather than over-paying", () => {
    expect(saverShareCents(2_000_00, 1_000_00, 500_00)).toBe(0);
    expect(saverShareCents(0, 1_000_00, 500_00)).toBe(0);
    expect(saverShareCents(100, 0, 500_00)).toBe(0);
    expect(saverShareCents(100, 1_000_00, 0)).toBe(0);
  });
});

describe("chanceBps", () => {
  it("matches the paper's table for 1,000 equal savers", () => {
    expect(chanceBps(1, 1_000)).toBe(10); // 0.1%
    expect(chanceBps(3, 1_000)).toBe(30); // 0.3%
    expect(chanceBps(5, 1_000)).toBe(50);
    expect(chanceBps(10, 1_000)).toBe(100);
    expect(chanceBps(20, 1_000)).toBe(200);
    expect(chanceBps(50, 1_000)).toBe(500);
  });

  it("is zero with no draw, and certain when there are at least as many rewards as savers", () => {
    expect(chanceBps(0, 1_000)).toBe(0);
    expect(chanceBps(5, 5)).toBe(10_000);
    expect(chanceBps(9, 5)).toBe(10_000);
  });
});

describe("PROGRAMS", () => {
  it("carries the paper's minimums and cycles, with weekly as the pilot", () => {
    expect(programById("daily")).toMatchObject({ minCents: 50_00, days: 1, status: "later" });
    expect(programById("weekly")).toMatchObject({ minCents: 200_00, days: 7, status: "pilot" });
    expect(programById("monthly")).toMatchObject({ minCents: 1_000_00, days: 30, status: "later" });
    expect(PROGRAMS.filter((p) => p.status === "pilot")).toHaveLength(1);
  });

  it("states every minimum in whole cents", () => {
    for (const p of PROGRAMS) expect(Number.isInteger(p.minCents)).toBe(true);
  });
});

describe("modelCycle", () => {
  it("reproduces the paper's scenario A end to end", () => {
    const c = modelCycle(programById("weekly"), 300_000_00, APY7);
    within1Cent(c.grossCents, 389.52);
    within1Cent(c.split.saversCents, 233.71);
    within1Cent(c.split.rewardsCents, 116.86);
    expect(c.tier.recipients).toBe(3);
    expect(c.awards).toHaveLength(3);
  });

  it("reproduces the paper's scenario B end to end", () => {
    const c = modelCycle(programById("weekly"), 5_000_000_00, APY7);
    within1Cent(c.grossCents, 6_492.03);
    within1Cent(c.split.saversCents, 3_895.22);
    within1Cent(c.split.rewardsCents, 1_947.61);
    expect(c.tier.recipients).toBe(10);
  });

  it("runs no draw on a pool too small to fund one", () => {
    const c = modelCycle(programById("weekly"), 10_000_00, APY7);
    expect(c.tier.recipients).toBe(0);
    expect(c.awards).toEqual([]);
    expect(c.carryForwardCents).toBe(c.split.rewardsCents);
  });

  it("distributes nothing at all when the strategy earned nothing", () => {
    const c = modelCycle(programById("weekly"), 300_000_00, 0);
    expect(c.grossCents).toBe(0);
    expect(c.split).toEqual({ saversCents: 0, rewardsCents: 0, protocolCents: 0, reserveCents: 0 });
    expect(c.awards).toEqual([]);
  });
});
