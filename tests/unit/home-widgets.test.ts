import { describe, expect, it } from "vitest";
import { WIDGETS, parseWidgetPrefs } from "@/components/home/widgets";
import { TABS } from "@/components/glass/bottom-nav";

const ids = Object.keys(WIDGETS);

describe("home widget prefs", () => {
  it("defaults: every widget once and on; no P2P widget (round 1 cut the Coming soon one)", () => {
    const prefs = parseWidgetPrefs(null);
    expect(prefs.map((p) => p.id)).toEqual(ids);
    expect(ids).not.toContain("p2p");
    expect(prefs.every((p) => p.on)).toBe(true);
    expect(prefs.find((p) => p.id === "discover")?.on).toBe(true);
  });

  it("keeps the saved order and switches, drops unknown and duplicate ids, adds new widgets at the end", () => {
    const raw = JSON.stringify([
      { id: "coins", on: false },
      { id: "nope", on: true },
      { id: "zeke", on: true },
      { id: "coins", on: true },
    ]);
    const prefs = parseWidgetPrefs(raw);
    expect(prefs.slice(0, 2)).toEqual([
      { id: "coins", on: false },
      { id: "zeke", on: true },
    ]);
    expect(prefs.map((p) => p.id).sort()).toEqual([...ids].sort());
  });

  it("falls back to defaults on broken storage", () => {
    expect(parseWidgetPrefs("{not json")).toEqual(parseWidgetPrefs(null));
    expect(parseWidgetPrefs('{"id":"coins"}')).toEqual(parseWidgetPrefs(null));
  });
});

describe("bottom nav", () => {
  it("is five flat tabs in order, Scan the lit one in the middle", () => {
    expect(TABS.map((t) => t.label)).toEqual(["Home", "Market", "Scan", "Earn", "Card"]);
    expect(TABS.filter((t) => t.hero).map((t) => t.label)).toEqual(["Scan"]);
    // The lit tab sits in the middle of five, which is what makes it the hero.
    expect(TABS.findIndex((t) => t.hero)).toBe(2);
  });

  it("lights exactly one tab on every route a tab owns", () => {
    const owned: Record<string, string> = {
      "/": "Home",
      "/market": "Market",
      "/market/solana": "Market",
      "/scan": "Scan",
      "/scan/solana-pay": "Scan",
      "/grow": "Earn",
      "/grow/explore": "Earn",
      "/card": "Card",
      "/card/details": "Card",
    };
    for (const [path, label] of Object.entries(owned)) {
      expect(TABS.filter((t) => t.match(path)).map((t) => t.label)).toEqual([label]);
    }
  });

  it("lights no tab on a route no tab owns, so the bar never says you are somewhere you are not", () => {
    for (const p of ["/send", "/receive", "/assets", "/history", "/me", "/trade", "/trade/perps", "/trade/collectibles"]) {
      expect(TABS.filter((t) => t.match(p))).toHaveLength(0);
    }
  });
});
