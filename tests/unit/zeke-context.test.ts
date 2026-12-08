import { describe, expect, it } from "vitest";
import { ZEKE_CONTEXTS, ZEKE_FIRST_SUGGESTION, parseZekeContext, safeZekeFrom, zekeContextFor, zekeHref } from "@/lib/zeke/context";
import { isSpendingQuestion } from "@/lib/zeke/insights";
import { parseRequest } from "@/lib/zeke/parse";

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

  it("keeps the query string, so Back returns to the same list or filter", () => {
    expect(zekeHref("/market?segment=stocks&vs=usd")).toBe("/zeke?from=%2Fmarket%3Fsegment%3Dstocks%26vs%3Dusd&context=market");
    expect(zekeHref("/market/solana?vs=idr&range=1M")).toBe("/zeke?from=%2Fmarket%2Fsolana%3Fvs%3Didr%26range%3D1M&context=market");
  });

  it("reads only known contexts", () => {
    expect(parseZekeContext("grow")).toBe("grow");
    expect(parseZekeContext(["card", "x"])).toBe("card");
    expect(parseZekeContext("settings")).toBeNull();
    expect(parseZekeContext(undefined)).toBeNull();
  });

  it("each tab leads with its own suggestion", () => {
    expect(ZEKE_FIRST_SUGGESTION.market).toBe("What did I spend this week?");
    expect(ZEKE_FIRST_SUGGESTION.grow).toBe("How much did I spend this week?");
    expect(ZEKE_FIRST_SUGGESTION.card).toBe("Spending this week");
    expect(ZEKE_FIRST_SUGGESTION.home).toBe("Pay Aisyah RM50");
  });

  it("every suggestion is something Zeke handles: a spending answer or a send draft, never \"how much?\"", () => {
    for (const ctx of ZEKE_CONTEXTS) {
      const s = ZEKE_FIRST_SUGGESTION[ctx];
      if (isSpendingQuestion(s)) continue;
      const r = parseRequest(s);
      expect(r.ok, `${ctx}: ${s}`).toBe(true);
    }
  });

  it("no suggestion talks about owing, credit or loans (D51)", () => {
    for (const s of Object.values(ZEKE_FIRST_SUGGESTION)) expect(s).not.toMatch(/(owe|owing|credit|loan|borrow)/i);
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

describe("Spending questions", () => {
  it("recognises this week's spending, in English and Malay", () => {
    for (const q of [
      "What did I spend this week?",
      "How much did I spend this week?",
      "how much have I spent so far",
      "Spending this week",
      "Zeke, what did I spend?",
      "Perbelanjaan minggu ini",
      "Berapa saya belanja minggu ini?",
    ]) {
      expect(isSpendingQuestion(q), q).toBe(true);
    }
  });

  it("leaves payments and other periods to the parser", () => {
    for (const q of ["Pay Aisyah RM50", "What did I spend this month?", "spend RM50", "What would I owe this month?", ""]) {
      expect(isSpendingQuestion(q), q).toBe(false);
    }
  });
});
