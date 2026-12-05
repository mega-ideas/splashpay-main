import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EXCHANGES,
  SEGMENT_INFO,
  changePct,
  chartGeometry,
  coinIdSchema,
  coinQuerySchema,
  downsample,
  formatCompact,
  formatPct,
  formatPrice,
  hasPerps,
  isWatchOnly,
  listQuerySchema,
  marketsPath,
  parseSegment,
  parseVs,
  pegStatus,
  priceDecimals,
  trendOf,
} from "@/lib/market";

describe("segments", () => {
  it("map to the CoinGecko categories checked on 5 Dec 2026", () => {
    expect(SEGMENT_INFO.top.category).toBeNull();
    expect(SEGMENT_INFO.solana.category).toBe("solana-ecosystem");
    expect(SEGMENT_INFO.stocks.category).toBe("xstocks-ecosystem");
    expect(SEGMENT_INFO.stable.category).toBe("stablecoins");
  });

  it("build the /coins/markets path", () => {
    expect(marketsPath("top", "myr")).toBe(
      "/coins/markets?vs_currency=myr&order=market_cap_desc&per_page=20&page=1&sparkline=true&price_change_percentage=24h",
    );
    expect(marketsPath("solana", "usd")).toContain("vs_currency=usd");
    expect(marketsPath("solana", "usd")).toMatch(/&category=solana-ecosystem$/);
  });

  it("fall back to Top coins and RM for anything unknown", () => {
    expect(parseSegment("stocks")).toBe("stocks");
    expect(parseSegment(["stable", "top"])).toBe("stable");
    expect(parseSegment("nfts")).toBe("top");
    expect(parseSegment(undefined)).toBe("top");
    expect(parseVs("usd")).toBe("usd");
    expect(parseVs("eur")).toBe("myr");
  });
});

describe("input validation", () => {
  it("accepts only known segments and units", () => {
    expect(listQuerySchema.parse({})).toEqual({ segment: "top", vs: "myr" });
    expect(listQuerySchema.parse({ segment: "stable", vs: "usd" })).toEqual({ segment: "stable", vs: "usd" });
    expect(() => listQuerySchema.parse({ segment: "memes" })).toThrow();
    expect(() => listQuerySchema.parse({ vs: "btc" })).toThrow();
  });

  it("accepts CoinGecko-shaped coin ids and nothing that could change the path", () => {
    for (const ok of ["solana", "usd-coin", "nvidia-xstock", "hive_dollar", "_", "-11"]) expect(coinIdSchema.safeParse(ok).success).toBe(true);
    for (const bad of ["", "Solana", "../coins", "sol/ana", "sol?x=1", "sol&vs=1", "a.b", "x".repeat(101), "sol ana"])
      expect(coinIdSchema.safeParse(bad).success).toBe(false);
    expect(coinQuerySchema.parse({ id: "solana" })).toEqual({ id: "solana", vs: "myr", range: "7D" });
    expect(() => coinQuerySchema.parse({ id: "solana", range: "5Y" })).toThrow();
  });
});

describe("formatting", () => {
  it("picks decimals by size", () => {
    expect(priceDecimals(51784.66)).toBe(2);
    expect(priceDecimals(1)).toBe(2);
    expect(priceDecimals(0.8239)).toBe(4);
    expect(priceDecimals(0.0000020159)).toBe(9);
  });

  it("formats prices in RM and US$", () => {
    expect(formatPrice(278.125, "myr")).toBe("RM 278.13");
    expect(formatPrice(51784.66, "usd")).toBe("US$51,784.66");
    expect(formatPrice(0.8239, "usd")).toBe("US$0.8239");
    expect(formatPrice(0.0000020159, "usd")).toBe("US$0.000002016");
    expect(formatPrice(null, "myr")).toBe("–");
    expect(formatPrice(Number.NaN, "myr")).toBe("–");
  });

  it("formats big numbers compactly", () => {
    expect(formatCompact(39_130_000_000, "usd")).toBe("US$39.13B");
    expect(formatCompact(7_160_000_000, "myr")).toBe("RM 7.16B");
    expect(formatCompact(1_234_000_000_000, "usd")).toBe("US$1.23T");
    expect(formatCompact(812_400_000, "myr")).toBe("RM 812.40M");
    expect(formatCompact(950, "myr")).toBe("RM 950.00");
    expect(formatCompact(null, "myr")).toBe("–");
  });

  it("formats percentages with a real minus sign", () => {
    expect(formatPct(2.6)).toBe("+2.6%");
    expect(formatPct(-1.14)).toBe("−1.1%");
    expect(formatPct(22.31)).toBe("+22.3%");
    expect(formatPct(0.04)).toBe("0.0%");
    expect(formatPct(-0.04)).toBe("0.0%");
    expect(formatPct(null)).toBe("–");
    expect(trendOf(0.04)).toBe("flat");
    expect(trendOf(-0.4)).toBe("down");
    expect(trendOf(5)).toBe("up");
    expect(trendOf(null)).toBe("flat");
  });

  it("works out the change over a series", () => {
    expect(changePct([100, 90, 110])).toBeCloseTo(10);
    expect(changePct([70.31, 65.38])).toBeCloseTo(-7.0118, 3);
    expect(changePct([5])).toBeNull();
    expect(changePct([0, 5])).toBeNull();
  });
});

describe("pegs, watch-only and perps", () => {
  it("is on peg within 1%", () => {
    expect(pegStatus(0.9991)).toBe("on");
    expect(pegStatus(1.01)).toBe("on");
    expect(pegStatus(0.985)).toBe("off");
    expect(pegStatus(1.02)).toBe("off");
    expect(pegStatus(0)).toBeNull();
    expect(pegStatus(Number.NaN)).toBeNull();
  });

  it("treats tokenized stocks as watch-only and offers perps only where Jupiter has them", () => {
    expect(isWatchOnly("nvidia-xstock")).toBe(true);
    expect(isWatchOnly("solana")).toBe(false);
    expect(hasPerps("solana")).toBe(true);
    expect(hasPerps("bitcoin")).toBe(true);
    expect(hasPerps("bonk")).toBe(false);
  });

  it("lists the five SC-registered exchanges, text only, on https", () => {
    expect(EXCHANGES.map((x) => x.name)).toEqual(["Hata", "Luno Malaysia", "MX Global", "SINEGY DAX", "Kinetic DAX"]);
    for (const x of EXCHANGES) {
      expect(x.url).toMatch(/^https:\/\//);
      expect(x.badge).toMatch(/^[A-Z]{2}$/);
    }
    expect(new Set(EXCHANGES.map((x) => x.url)).size).toBe(EXCHANGES.length);
  });
});

describe("chart maths", () => {
  it("downsamples and keeps both ends", () => {
    const pts = Array.from({ length: 289 }, (_, i) => i);
    const d = downsample(pts, 160);
    expect(d).toHaveLength(160);
    expect(d[0]).toBe(0);
    expect(d[159]).toBe(288);
    expect(downsample([1, 2, 3], 10)).toEqual([1, 2, 3]);
  });

  it("draws a path inside the box, high at the top and low at the bottom", () => {
    const g = chartGeometry([10, 20, 15], 100, 50, 5)!;
    expect(g.line).toBe("M0,45 L50,5 L100,25");
    expect(g.area).toBe("M0,45 L50,5 L100,25 L100,50 L0,50 Z");
    expect(g.max).toBe(20);
    expect(g.min).toBe(10);
    expect(g.maxX).toBe(0.5);
    expect(g.minX).toBe(0);
    expect(g.last).toEqual({ x: 100, y: 25 });
  });

  it("draws a flat series through the middle and skips what it can't draw", () => {
    expect(chartGeometry([3, 3, 3], 100, 40)!.line).toBe("M0,20 L50,20 L100,20");
    expect(chartGeometry([1], 100, 40)).toBeNull();
    expect(chartGeometry([], 100, 40)).toBeNull();
    expect(chartGeometry([1, 2], 100, 10, 5)).toBeNull();
    expect(chartGeometry([1, Number.NaN, 2], 100, 40, 0)!.line).toBe("M0,40 L100,0");
  });
});

/* ------------------------------------------------------------- server side */

const cg = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("@/server/coingecko", () => ({ cgFetch: cg.fetch }));

const AS_OF = new Date("2026-12-05T06:00:00Z");
const ok = <T,>(value: T, stale = false, asOf = AS_OF) => ({ value, asOf, stale });

function coin(id: string, price: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    symbol: id.slice(0, 4),
    name: id,
    image: `https://coin-images.coingecko.com/coins/images/1/large/${id}.png`,
    current_price: price,
    market_cap: 1e9,
    market_cap_rank: 7,
    fully_diluted_valuation: 2e9,
    total_volume: 3e8,
    price_change_percentage_24h: -0.4,
    sparkline_in_7d: { price: [1, 2, 3] },
    ...extra,
  };
}

describe("market server", () => {
  // Braces matter: a hook that returns a function gets it called as cleanup.
  beforeEach(() => {
    cg.fetch.mockReset();
  });
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("maps a list, drops rows without a price and foreign images", async () => {
    const { getMarketList } = await import("@/server/market");
    cg.fetch.mockResolvedValueOnce(
      ok([coin("solana", 278.12), coin("broken", 1, { current_price: null }), coin("jupiter", 1.02, { image: "https://evil.example/x.png" })]),
    );
    const r = await getMarketList("solana", "myr");
    expect(cg.fetch).toHaveBeenCalledWith(expect.stringContaining("category=solana-ecosystem"));
    expect(r.rows.map((x) => x.id)).toEqual(["solana", "jupiter"]);
    expect(r.rows[0]).toMatchObject({ symbol: "SOLA", price: 278.12, change24h: -0.4, rank: 7, spark: [1, 2, 3], peg: null });
    expect(r.rows[1]!.image).toBeNull();
    expect(r).toMatchObject({ segment: "solana", vs: "myr", stale: false, asOf: AS_OF.toISOString(), source: "CoinGecko" });
  });

  it("peg-checks dollar stablecoins in US$ and puts MYRC first, in RM", async () => {
    const { getMarketList } = await import("@/server/market");
    const older = new Date("2026-12-05T05:58:00Z");
    cg.fetch.mockImplementation(async (path: string) => {
      if (path.includes("ids=blox-myrc")) return ok([coin("blox-myrc", 0.998)]);
      if (path.includes("vs_currency=usd")) return ok([coin("tether", 0.9987), coin("usd-coin", 0.97), coin("euro-coin", 1.16)], true, older);
      return ok([coin("tether", 4.18), coin("usd-coin", 4.06), coin("euro-coin", 4.86)]);
    });
    const r = await getMarketList("stable", "myr");
    expect(r.rows.map((x) => x.id)).toEqual(["blox-myrc", "tether", "usd-coin", "euro-coin"]);
    expect(r.rows[0]!.peg).toEqual({ status: "on", against: "MYR", price: 0.998 });
    expect(r.rows[1]!.peg).toEqual({ status: "on", against: "USD", price: 0.9987 });
    expect(r.rows[2]!.peg).toMatchObject({ status: "off", against: "USD" });
    // Not a dollar coin: no peg claim.
    expect(r.rows[3]!.peg).toBeNull();
    // As fresh as the oldest price used, and stale if any part was.
    expect(r.stale).toBe(true);
    expect(r.asOf).toBe(older.toISOString());
  });

  it("returns a coin with its chart, and 404s a coin CoinGecko doesn't list", async () => {
    const { getCoinDetail } = await import("@/server/market");
    const { ApiError } = await import("@/server/errors");
    cg.fetch.mockImplementation(async (path: string) => {
      if (path.startsWith("/coins/solana/market_chart")) {
        expect(path).toBe("/coins/solana/market_chart?vs_currency=usd&days=30");
        return ok({ prices: [[1, 100], [2, 90], [3, 110]] });
      }
      if (path.includes("ids=solana")) return ok([coin("solana", 65.73)]);
      return ok([]);
    });
    const d = await getCoinDetail("solana", "usd", "1M");
    expect(d).toMatchObject({ id: "solana", price: 65.73, marketCap: 1e9, volume24h: 3e8, fdv: 2e9, rank: 7, perps: true, watchOnly: false, range: "1M" });
    expect(d.chart?.points).toEqual([[1, 100], [2, 90], [3, 110]]);
    expect(d.chart?.change).toBeCloseTo(10);

    const err = await getCoinDetail("not-a-coin", "myr", "7D").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as InstanceType<typeof ApiError>).status).toBe(404);
  });

  it("still shows the coin when only the chart fails", async () => {
    const { getCoinDetail } = await import("@/server/market");
    cg.fetch.mockImplementation(async (path: string) => {
      if (path.includes("market_chart")) throw new Error("CoinGecko 429");
      return ok([coin("nvidia-xstock", 556.32)]);
    });
    const d = await getCoinDetail("nvidia-xstock", "myr", "7D");
    expect(d.chart).toBeNull();
    expect(d.watchOnly).toBe(true);
    expect(d.perps).toBe(false);
  });
});
