import { describe, expect, it } from "vitest";
import { REGULATED_EXCHANGES } from "@/lib/exchanges";
import { EXCHANGES } from "@/lib/market";
import { COUNTRIES } from "@/lib/regions";

describe("regulated exchanges by country", () => {
  it("covers every country, Malaysia from the SC list", () => {
    expect(Object.keys(REGULATED_EXCHANGES).sort()).toEqual([...COUNTRIES].sort());
    expect(REGULATED_EXCHANGES.MY.exchanges).toBe(EXCHANGES);
  });

  it("links only to https sites, with text badges and a checked date", () => {
    for (const region of Object.values(REGULATED_EXCHANGES)) {
      expect(region.checked).toMatch(/^\d{1,2} \w{3} \d{4}$/);
      if (region.registerUrl) expect(region.registerUrl).toMatch(/^https:\/\//);
      const names = region.exchanges.map((x) => x.name);
      expect(new Set(names).size).toBe(names.length);
      for (const x of region.exchanges) {
        expect(x.url).toMatch(/^https:\/\/[^\s"'<>]+$/);
        expect(x.badge).toMatch(/^[A-Z]{2}$/);
      }
    }
  });

  it("says so where nothing is licensed yet", () => {
    expect(REGULATED_EXCHANGES.VN.exchanges).toHaveLength(0);
    expect(REGULATED_EXCHANGES.VN.note).toBeTruthy();
  });
});
