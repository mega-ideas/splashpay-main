import { describe, expect, it } from "vitest";
import { ZEKE_FIRST_SUGGESTION, parseZekeContext, safeZekeFrom, zekeContextFor, zekeHref } from "@/lib/zeke/context";

describe("Zeke button context", () => {
  it("maps each tab to its context, anything else to home", () => {
    expect(zekeContextFor("/")).toBe("home");
    expect(zekeContextFor("/grow")).toBe("grow");
    expect(zekeContextFor("/grow/explore")).toBe("grow");
    expect(zekeContextFor("/card")).toBe("card");
    expect(zekeContextFor("/market?vs=usd")).toBe("market");
    expect(zekeContextFor("/send")).toBe("home");
  });

  it("links to /zeke with where it came from", () => {
    expect(zekeHref("/market")).toBe("/zeke?from=%2Fmarket&context=market");
    expect(zekeHref("/")).toBe("/zeke?from=%2F&context=home");
  });

  it("reads only known contexts", () => {
    expect(parseZekeContext("grow")).toBe("grow");
    expect(parseZekeContext(["card", "x"])).toBe("card");
    expect(parseZekeContext("settings")).toBeNull();
    expect(parseZekeContext(undefined)).toBeNull();
  });

  it("each tab leads with its own suggestion", () => {
    expect(ZEKE_FIRST_SUGGESTION.market).toBe("Is Solana Shariah-compliant?");
    expect(ZEKE_FIRST_SUGGESTION.grow).toBe("Move RM300 to Earn");
    expect(ZEKE_FIRST_SUGGESTION.card).toBe("What would I owe this month?");
    expect(ZEKE_FIRST_SUGGESTION.home).toBe("Pay Aisyah RM50");
  });
});

describe("Back from Zeke", () => {
  it("goes back to a path on this site", () => {
    expect(safeZekeFrom("/grow")).toBe("/grow");
    expect(safeZekeFrom("/market?vs=usd")).toBe("/market?vs=usd");
  });

  it("never leaves the site, and never loops to /zeke", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "", "/zeke", "/zeke?from=/", "grow"]) {
      expect(safeZekeFrom(bad), bad).toBe("/");
    }
    expect(safeZekeFrom(undefined)).toBe("/");
    expect(safeZekeFrom(null)).toBe("/");
  });
});
