import { describe, expect, it } from "vitest";
import { accruedBase, parseSeen, perDayBase, serializeSeen, sinceLastVisitBase, startOfDayMs } from "@/lib/daily-earn";

const USDC = (n: number) => BigInt(n) * 1_000_000n;
const DAY = 86_400_000;

describe("daily earnings estimate", () => {
  it("works out a day at the yearly rate, rounded down", () => {
    // 1,000 USDC at 5.00% a year: 50 / 365 = 0.136986 USDC a day.
    expect(perDayBase(USDC(1000), 500)).toBe(136_986n);
    expect(perDayBase(0n, 500)).toBe(0n);
    expect(perDayBase(USDC(1000), 0)).toBe(0n);
    expect(perDayBase(USDC(1000), Number.NaN)).toBe(0n);
  });

  it("adds up over time, never negative, capped at a year", () => {
    expect(accruedBase(136_986n, 0, DAY / 2)).toBe(68_493n);
    expect(accruedBase(136_986n, 1000, 0)).toBe(0n);
    expect(accruedBase(1n, 0, DAY * 1000)).toBe(365n);
  });

  it("finds midnight in Malaysia", () => {
    // 2026-12-08 01:30 MYT is 2026-12-07 17:30 UTC; midnight MYT is 16:00 UTC the day before.
    const now = Date.UTC(2026, 11, 7, 17, 30);
    expect(startOfDayMs(now)).toBe(Date.UTC(2026, 11, 7, 16, 0));
    expect(startOfDayMs(Date.UTC(2026, 11, 7, 16, 0))).toBe(Date.UTC(2026, 11, 7, 16, 0));
  });

  it("counts only money that was in Earn the whole time since the last visit", () => {
    const seen = { at: 0, positionBase: USDC(1000) };
    expect(sinceLastVisitBase(seen, USDC(5000), 500, DAY)).toBe(136_986n);
    expect(sinceLastVisitBase(seen, USDC(500), 500, DAY)).toBe(68_493n);
    expect(sinceLastVisitBase(seen, USDC(1000), 500, 30_000)).toBeNull();
    expect(sinceLastVisitBase(null, USDC(1000), 500, DAY)).toBeNull();
  });

  it("reads back only what it saved", () => {
    const s = { at: 1_765_000_000_000, positionBase: USDC(12) };
    expect(parseSeen(serializeSeen(s))).toEqual(s);
    for (const bad of [null, "", "{", '{"at":1,"positionBase":"-5"}', '{"at":"x","positionBase":"1"}']) expect(parseSeen(bad)).toBeNull();
  });
});
