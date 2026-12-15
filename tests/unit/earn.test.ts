import { describe, expect, it } from "vitest";
import { checkEarnBalanceChange, formatBps, mean30dBps } from "@/lib/earn";
import { asOfText } from "@/lib/yields";

describe("earn helpers", () => {
  it("formats Jupiter's basis points", () => {
    expect(formatBps(325)).toBe("3.25%");
    expect(formatBps(1200)).toBe("12.00%");
  });

  it("averages the last 30 days of DeFiLlama points only", () => {
    const now = Date.parse("2026-12-05T08:00:00Z");
    const pts = [
      { timestamp: "2026-10-01T00:00:00Z", apy: 50 }, // too old
      { timestamp: "2026-11-20T00:00:00Z", apy: 4 },
      { timestamp: "2026-12-04T00:00:00Z", apy: 5 },
      { timestamp: "2026-12-05T00:00:00Z", apy: null },
    ];
    expect(mean30dBps(pts, now)).toBe(450);
    expect(mean30dBps([], now)).toBeNull();
  });

  it("requires a deposit to take exactly the amount", () => {
    expect(checkEarnBalanceChange("deposit", 10_000_000n, 9_000_000n, 1_000_000n)).toEqual({ ok: true });
    expect(checkEarnBalanceChange("deposit", 10_000_000n, 8_999_999n, 1_000_000n).ok).toBe(false);
  });

  it("lets a withdraw differ by one base unit of share rounding, no more", () => {
    expect(checkEarnBalanceChange("withdraw", 0n, 999_999n, 1_000_000n)).toEqual({ ok: true });
    expect(checkEarnBalanceChange("withdraw", 0n, 999_998n, 1_000_000n).ok).toBe(false);
    expect(checkEarnBalanceChange("withdraw", 5n, 5n, 1_000_000n).ok).toBe(false);
  });
});

describe("the rate's as-of line says the date, not the minute", () => {
  it("gives day, month and year, and no clock time", () => {
    const text = asOfText("2026-12-15T07:01:00+08:00");
    expect(text).toContain("Dec");
    expect(text).toContain("2026");
    // A 30-day mean is not accurate to the minute, and claiming it was both
    // overstated the number and wrapped the line onto a third row.
    expect(text).not.toMatch(/\d:\d\d/);
    expect(text).not.toMatch(/am|pm/i);
  });

  it("says nothing at all when there is no date to show", () => {
    expect(asOfText(null)).toBe("");
    expect(asOfText(undefined)).toBe("");
    expect(asOfText("not a date")).toBe("");
  });
});
