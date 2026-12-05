import { describe, expect, it } from "vitest";
import {
  COIN_LIST,
  COIN_LIST_IDS,
  HATA_LISTINGS,
  LISTINGS_CHECKED,
  LUNO_LISTINGS,
  POL_NOTE,
  SC_DIGITAL_ASSETS_URL,
  SC_RULED_IDS,
  availabilityText,
  formatRulingDate,
  hasShariahRuling,
  listedOn,
  ordinal,
  rulingText,
  shariahRuling,
} from "@/lib/coin-listings";
import { coinIdSchema } from "@/lib/market";

describe("SC Shariah rulings", () => {
  it("list every ruled coin once, with a valid CoinGecko id", () => {
    expect(new Set(SC_RULED_IDS).size).toBe(SC_RULED_IDS.length);
    expect(SC_RULED_IDS).toHaveLength(15);
    for (const id of SC_RULED_IDS) expect(coinIdSchema.safeParse(id).success).toBe(true);
  });

  it("look up a ruling by CoinGecko id", () => {
    expect(shariahRuling("bitcoin")).toEqual({ meeting: 234, date: "2020-07-20", note: null });
    expect(shariahRuling("bitcoin-cash")).toEqual({ meeting: 247, date: "2021-08-23", note: null });
    expect(shariahRuling("solana")).toEqual({ meeting: 264, date: "2023-01-12", note: null });
    expect(shariahRuling("uniswap")).toMatchObject({ meeting: 265, date: "2023-02-09" });
    expect(shariahRuling("avalanche-2")).toMatchObject({ meeting: 271, date: "2023-08-10" });
    expect(shariahRuling("cosmos")).toMatchObject({ meeting: 279, date: "2024-05-16" });
    expect(shariahRuling("worldcoin-wld")).toMatchObject({ meeting: 280, date: "2024-06-11" });
    expect(shariahRuling("stellar")).toMatchObject({ meeting: 286, date: "2024-12-10" });
    expect(hasShariahRuling("ripple")).toBe(true);
  });

  it("have no ruling for other coins: null, not a verdict", () => {
    for (const id of ["dogecoin", "tether", "usd-coin", "blox-myrc", "binancecoin", "not-a-coin", ""]) {
      expect(shariahRuling(id)).toBeNull();
      expect(hasShariahRuling(id)).toBe(false);
    }
  });

  it("note that the Polygon (MATIC) ruling is applied to POL", () => {
    expect(shariahRuling("polygon-ecosystem-token")).toEqual({ meeting: 271, date: "2023-08-10", note: POL_NOTE });
    expect(POL_NOTE).toBe("The ruling names Polygon (MATIC); Hata and Luno apply it to POL.");
    // Only POL carries a note.
    expect(SC_RULED_IDS.filter((id) => shariahRuling(id)?.note)).toEqual(["polygon-ecosystem-token"]);
  });

  it("format the ruling as meeting and date", () => {
    expect(rulingText(shariahRuling("solana")!)).toBe("SC Shariah Advisory Council, 264th meeting (12 Jan 2023)");
    expect(rulingText(shariahRuling("polygon-ecosystem-token")!)).toBe("SC Shariah Advisory Council, 271st meeting (10 Aug 2023)");
    expect(rulingText(shariahRuling("bitcoin")!)).toBe("SC Shariah Advisory Council, 234th meeting (20 Jul 2020)");
    expect(formatRulingDate("2024-12-10")).toBe("10 Dec 2024");
    expect(formatRulingDate("nope")).toBe("nope");
  });

  it("write ordinals in English", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111, 234, 247, 271, 272, 273, 280].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "23rd",
      "101st",
      "111th",
      "234th",
      "247th",
      "271st",
      "272nd",
      "273rd",
      "280th",
    ]);
  });

  it("cite the SC page and the date checked", () => {
    expect(SC_DIGITAL_ASSETS_URL).toBe("https://www.sc.com.my/digital-assets");
    expect(LISTINGS_CHECKED).toBe("5 Dec 2026");
  });
});

describe("Hata and Luno listings", () => {
  it("have no duplicates within an exchange, and valid ids", () => {
    for (const list of [HATA_LISTINGS, LUNO_LISTINGS]) {
      expect(new Set(list.map((l) => l.id)).size).toBe(list.length);
      expect(new Set(list.map((l) => l.symbol)).size).toBe(list.length);
      for (const l of list) expect(coinIdSchema.safeParse(l.id).success).toBe(true);
    }
    expect(HATA_LISTINGS).toHaveLength(89);
    expect(LUNO_LISTINGS).toHaveLength(52);
  });

  it("use the same id and ticker for a coin on both", () => {
    const hata = new Map(HATA_LISTINGS.map((l) => [l.id, l.symbol]));
    for (const l of LUNO_LISTINGS) if (hata.has(l.id)) expect(hata.get(l.id)).toBe(l.symbol);
  });

  it("union into one Coins list with no duplicates, small enough for one CoinGecko call", () => {
    expect(new Set(COIN_LIST_IDS).size).toBe(COIN_LIST_IDS.length);
    expect(COIN_LIST_IDS).toHaveLength(91);
    expect(COIN_LIST_IDS.length).toBeLessThanOrEqual(250);
    // Every coin from either exchange is in it.
    for (const l of [...HATA_LISTINGS, ...LUNO_LISTINGS]) expect(COIN_LIST_IDS).toContain(l.id);
    // Hata's order first, then Luno-only coins.
    expect(COIN_LIST_IDS.slice(0, 3)).toEqual(["bitcoin", "ethereum", "binancecoin"]);
    expect(COIN_LIST.slice(-2).map((l) => l.symbol)).toEqual(["TAO", "PAXG"]);
  });

  it("claim no stablecoins", () => {
    for (const id of ["tether", "usd-coin", "blox-myrc", "dai", "usds"]) expect(COIN_LIST_IDS).not.toContain(id);
  });

  it("include every SC-ruled coin", () => {
    for (const id of SC_RULED_IDS) expect(COIN_LIST_IDS).toContain(id);
  });

  it("say where a coin is available", () => {
    expect(listedOn("bitcoin")).toEqual(["hata", "luno"]);
    expect(listedOn("dogecoin")).toEqual(["hata"]);
    expect(listedOn("worldcoin-wld")).toEqual(["hata"]);
    expect(listedOn("bittensor")).toEqual(["luno"]);
    expect(listedOn("tether")).toEqual([]);
    expect(availabilityText("solana")).toBe("Available on: Hata · Luno");
    expect(availabilityText("dogecoin")).toBe("Available on: Hata");
    expect(availabilityText("pax-gold")).toBe("Available on: Luno");
    expect(availabilityText("usd-coin")).toBe("Not on Hata or Luno");
  });
});
