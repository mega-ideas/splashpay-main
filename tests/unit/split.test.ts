import { describe, expect, it } from "vitest";
import { MAX_SPLIT_WAYS, MIN_SPLIT_WAYS, SplitError, shareLabel, splitSen, splitProgress } from "@/lib/orders/split";

describe("splitting a bill", () => {
  it("the shares add back up to the bill, for every total and every way", () => {
    // The one property that must never break: the café is owed the bill. A
    // rounding slip shows up here long before it shows up in a till.
    for (let ways = MIN_SPLIT_WAYS; ways <= MAX_SPLIT_WAYS; ways++) {
      for (let total = ways; total <= 2_000; total++) {
        const shares = splitSen(total, ways);
        expect(shares).toHaveLength(ways);
        expect(shares.reduce((a, b) => a + b, 0)).toBe(total);
      }
    }
  });

  it("RM 104.75 three ways is 34.92, 34.92, 34.91", () => {
    // The worked example from the build notes: two sen will not divide, so
    // the first two shares carry one each.
    expect(splitSen(10_475, 3)).toEqual([3_492, 3_492, 3_491]);
  });

  it("gives the odd sen to the earliest shares, never to the last", () => {
    expect(splitSen(10, 4)).toEqual([3, 3, 2, 2]);
    expect(splitSen(11, 4)).toEqual([3, 3, 3, 2]);
    expect(splitSen(13, 6)).toEqual([3, 2, 2, 2, 2, 2]);
  });

  it("divides evenly when it can, with no stray sen", () => {
    expect(splitSen(1_200, 4)).toEqual([300, 300, 300, 300]);
    expect(splitSen(900, 3)).toEqual([300, 300, 300]);
  });

  it("never asks anyone for nothing", () => {
    // A share of zero sen would be an order that can never be paid.
    for (let ways = MIN_SPLIT_WAYS; ways <= MAX_SPLIT_WAYS; ways++) {
      for (const share of splitSen(ways, ways)) expect(share).toBeGreaterThanOrEqual(1);
    }
  });

  it("the shares differ by at most one sen", () => {
    for (let ways = MIN_SPLIT_WAYS; ways <= MAX_SPLIT_WAYS; ways++) {
      for (const total of [ways, 101, 999, 10_475, 19_999]) {
        const shares = splitSen(total, ways);
        expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
      }
    }
  });

  it("refuses a bill too small to go round", () => {
    expect(() => splitSen(3, 4)).toThrow(SplitError);
    expect(() => splitSen(1, 2)).toThrow(SplitError);
  });

  it("refuses a number of ways it does not offer", () => {
    for (const ways of [0, 1, MAX_SPLIT_WAYS + 1, 99, 2.5, Number.NaN]) {
      expect(() => splitSen(10_000, ways)).toThrow(SplitError);
    }
  });

  it("refuses a total that is not whole positive sen", () => {
    // Money is integers; a float here means someone priced in ringgit.
    for (const total of [0, -1, 10.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => splitSen(total, 2)).toThrow(SplitError);
    }
  });
});

describe("share label", () => {
  it("counts from one, the way the table does", () => {
    expect(shareLabel(0, 4)).toBe("Share 1 of 4");
    expect(shareLabel(3, 4)).toBe("Share 4 of 4");
  });
});

describe("split progress", () => {
  const share = (status: string) => ({ status });

  it("counts only the shares that are actually paid", () => {
    const p = splitProgress([share("paid"), share("pending"), share("created"), share("expired")]);
    expect(p).toMatchObject({ paid: 1, ways: 4, settled: false, label: "1 of 4 paid" });
  });

  it("is settled only when every share is paid", () => {
    expect(splitProgress([share("paid"), share("paid")]).settled).toBe(true);
    expect(splitProgress([share("paid"), share("expired")]).settled).toBe(false);
  });

  it("is not settled with no shares at all", () => {
    // An empty group is a bug upstream, not a bill that paid itself.
    expect(splitProgress([]).settled).toBe(false);
  });
});
