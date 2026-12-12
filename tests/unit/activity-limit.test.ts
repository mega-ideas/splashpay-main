import { describe, expect, it } from "vitest";
import { ACTIVITY_LIMIT_DEFAULT, ACTIVITY_LIMIT_MAX, clampActivityLimit } from "@/lib/activity";

// The limit reaches three database queries, so anything a caller can put in a
// query string has to come out as a sane row count.

describe("how many activity rows the server will return", () => {
  it("uses the default when nothing is asked for", () => {
    expect(clampActivityLimit(null)).toBe(ACTIVITY_LIMIT_DEFAULT);
  });

  it("honours a plain number", () => {
    expect(clampActivityLimit("1")).toBe(1);
    expect(clampActivityLimit("30")).toBe(30);
    expect(clampActivityLimit(String(ACTIVITY_LIMIT_MAX))).toBe(ACTIVITY_LIMIT_MAX);
  });

  it("never returns more than the maximum, whatever is asked", () => {
    expect(clampActivityLimit("1000000")).toBe(ACTIVITY_LIMIT_MAX);
    expect(clampActivityLimit("1e9")).toBe(ACTIVITY_LIMIT_MAX);
  });

  it("falls back to the default for anything that isn't a whole count", () => {
    for (const bad of ["", "0", "-5", "abc", "2.5", "NaN", "Infinity", " ", "12,"]) {
      expect(clampActivityLimit(bad)).toBe(ACTIVITY_LIMIT_DEFAULT);
    }
  });

  it("is never zero, so the feed can't be silently emptied by a query string", () => {
    for (const q of [null, "", "0", "-1", "abc", "99999"]) expect(clampActivityLimit(q)).toBeGreaterThan(0);
  });
});
