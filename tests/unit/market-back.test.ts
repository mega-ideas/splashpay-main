import { describe, expect, it } from "vitest";
import { marketBackHref, marketListHref } from "@/lib/market";

// Back from a coin page returns to the Market list and filter the person came
// from, in the unit the coin page shows now.

describe("marketListHref", () => {
  it("leaves defaults out of the address", () => {
    expect(marketListHref("top", "myr", "shariah")).toBe("/market");
    expect(marketListHref("top", "usd", "all")).toBe("/market?filter=all&vs=usd");
    expect(marketListHref("stocks", "idr", "all")).toBe("/market?segment=stocks&vs=idr");
  });
});

describe("marketBackHref", () => {
  it("keeps the saved list and filter, with the coin page's unit", () => {
    expect(marketBackHref("?segment=stable&vs=usd", "myr")).toBe("/market?segment=stable");
    expect(marketBackHref("?filter=all", "sgd")).toBe("/market?filter=all&vs=sgd");
  });

  it("falls back to the default list for nothing saved or junk", () => {
    expect(marketBackHref(null, "usd")).toBe("/market?vs=usd");
    expect(marketBackHref("?segment=evil&filter=%3Cx%3E", "myr")).toBe("/market");
  });
});
