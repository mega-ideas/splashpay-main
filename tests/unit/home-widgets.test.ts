import { describe, expect, it } from "vitest";
import { WIDGETS, parseWidgetPrefs } from "@/components/home/widgets";
import { isTradeMode } from "@/components/glass/bottom-nav";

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

describe("nav mode", () => {
  it("Trade mode covers Trade, Spot, Perpetual, Collectibles and Markets", () => {
    for (const p of ["/trade", "/trade/perps", "/trade/collectibles", "/market", "/market/solana"]) expect(isTradeMode(p)).toBe(true);
  });
  it("Pay mode covers Home, Scan, Earn, Card and the rest (round 1: Earn is a Pay tab)", () => {
    for (const p of ["/", "/scan", "/grow", "/grow/explore", "/card", "/recipients", "/assets", "/send"]) expect(isTradeMode(p)).toBe(false);
  });
});
