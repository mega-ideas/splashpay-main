import { DISPLAY_CURRENCIES } from "@/lib/currency";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COIN_LIST_IDS } from "@/lib/coin-listings";
import {
  COIN_FILTER_LABEL,
  EXCHANGES,
  HATA,
  KNOWN_MINTS,
  SEGMENT_INFO,
  changeInUsd,
  changePct,
  chartGeometry,
  matchCoins,
  RANGES,
  RANGE_INFO,
  VS,
  VS_LABEL,
  candleQuerySchema,
  coinHref,
  coinIdSchema,
  coinQuerySchema,
  downsample,
  formatCompact,
  formatChartNumber,
  formatNumber,
  formatPct,
  formatPrice,
  formatSupply,
  idrDecimals,
  hasPerps,
  hataUrl,
  isSolanaAddress,
  isWatchOnly,
  jupiterBuyUrl,
  listQuerySchema,
  marketsPath,
  parseCoinFilter,
  parseRange,
  parseSegment,
  parseVs,
  pegStatus,
  priceDecimals,
  solanaMintFrom,
  trendOf,
  usdFxFrom,
  vsQuery,
  zoneFor,
} from "@/lib/market";

describe("segments", () => {
  it("map to the CoinGecko categories checked on 5 Dec 2026; the Coins list is Hata and Luno's coins", () => {
    expect(SEGMENT_INFO.top).toEqual({ label: "Coins", category: null });
    expect(Object.keys(SEGMENT_INFO)).toEqual(["top", "stocks", "stable"]);
    expect(SEGMENT_INFO.stocks.category).toBe("xstocks-ecosystem");
    expect(SEGMENT_INFO.stable.category).toBe("stablecoins");
  });

  it("build the /coins/markets path", () => {
    // Coins: every Hata and Luno coin by id, in one call of up to 250, by market cap.
    expect(marketsPath("top", "myr")).toBe(
      "/coins/markets?vs_currency=myr&order=market_cap_desc&per_page=250&page=1&sparkline=true&price_change_percentage=24h&precision=full" +
        `&ids=${COIN_LIST_IDS.join(",")}`,
    );
    expect(COIN_LIST_IDS.length).toBeLessThanOrEqual(250);
    expect(marketsPath("top", "idr")).toContain("vs_currency=idr");
    expect(marketsPath("top", "myr")).not.toContain("category=");
    expect(marketsPath("stocks", "usd")).toContain("vs_currency=usd");
    expect(marketsPath("stocks", "usd")).toMatch(/&category=xstocks-ecosystem$/);
  });

  it("Coins filter: everything by default, or only coins with an SC ruling", () => {
    expect(parseCoinFilter(undefined)).toBe("all");
    expect(parseCoinFilter("all")).toBe("all");
    expect(parseCoinFilter(["all", "shariah"])).toBe("all");
    expect(parseCoinFilter("halal")).toBe("all");
    expect(COIN_FILTER_LABEL).toEqual({ shariah: "Shariah-compliant", all: "All" });
  });

  it("fall back to Coins and RM for anything unknown (?segment=top still works)", () => {
    expect(parseSegment("stocks")).toBe("stocks");
    expect(parseSegment(["stable", "top"])).toBe("stable");
    expect(parseSegment("nfts")).toBe("top");
    expect(parseSegment(undefined)).toBe("top");
    expect(parseVs("usd")).toBe("usd");
    expect(parseVs("idr")).toBe("idr");
    // The euro joined the list on 16 Dec 2026, when Market started following
    // the display currency. A code that is still not one of the twelve falls
    // back to ringgit.
    expect(parseVs("eur")).toBe("eur");
    expect(parseVs("jpy")).toBe("myr");
    expect(parseVs("nonsense")).toBe("myr");
  });
});

describe("input validation", () => {
  it("accepts only known segments and units", () => {
    expect(listQuerySchema.parse({})).toEqual({ segment: "top", vs: "myr" });
    expect(listQuerySchema.parse({ segment: "stable", vs: "usd" })).toEqual({ segment: "stable", vs: "usd" });
    expect(listQuerySchema.parse({ vs: "idr" })).toEqual({ segment: "top", vs: "idr" });
    expect(() => listQuerySchema.parse({ segment: "memes" })).toThrow();
    expect(() => listQuerySchema.parse({ vs: "btc" })).toThrow();
  });

  it("accepts CoinGecko-shaped coin ids and nothing that could change the path", () => {
    for (const ok of ["solana", "usd-coin", "nvidia-xstock", "hive_dollar", "_", "-11"]) expect(coinIdSchema.safeParse(ok).success).toBe(true);
    for (const bad of ["", "Solana", "../coins", "sol/ana", "sol?x=1", "sol&vs=1", "a.b", "x".repeat(101), "sol ana"])
      expect(coinIdSchema.safeParse(bad).success).toBe(false);
    expect(coinQuerySchema.parse({ id: "solana" })).toEqual({ id: "solana", vs: "myr", range: "7D" });
    expect(() => coinQuerySchema.parse({ id: "solana", range: "5Y" })).toThrow();
    expect(coinQuerySchema.parse({ id: "solana", vs: "idr", range: "MAX" })).toEqual({ id: "solana", vs: "idr", range: "MAX" });
  });
});

describe("units and ranges", () => {
  it("offers the same twelve currencies the app displays in, ringgit first and the default", () => {
    // Market and the balance on Home read in one currency, so this list and
    // DISPLAY_CURRENCIES have to stay the same set (16 Dec 2026).
    expect(VS).toEqual(["myr", "usd", "idr", "sgd", "php", "thb", "vnd", "eur", "gbp", "aud", "cad", "ngn"]);
    expect([...VS].sort()).toEqual([...DISPLAY_CURRENCIES].map((c) => c.toLowerCase()).sort());
    expect(VS.map((v) => VS_LABEL[v])).toEqual(["MYR", "USD", "IDR", "SGD", "PHP", "THB", "VND", "EUR", "GBP", "AUD", "CAD", "NGN"]);
    expect(vsQuery("myr")).toBe("");
    expect(vsQuery("usd")).toBe("?vs=usd");
    expect(vsQuery("idr")).toBe("?vs=idr");
  });

  it("shows chart times in Malaysian time, or Western Indonesian time for rupiah", () => {
    expect(zoneFor("myr")).toEqual({ tz: "Asia/Kuala_Lumpur", abbr: "MYT", offsetSec: 28800 });
    expect(zoneFor("usd").abbr).toBe("MYT");
    expect(zoneFor("idr")).toEqual({ tz: "Asia/Jakarta", abbr: "WIB", offsetSec: 25200 });
    expect(zoneFor("thb")).toEqual({ tz: "Asia/Bangkok", abbr: "ICT", offsetSec: 25200 });
    expect(zoneFor("sgd").abbr).toBe("SGT");
    expect(zoneFor("php").abbr).toBe("PHT");
  });

  it("has six ranges, and still reads the old 24H as 1D", () => {
    expect(RANGES).toEqual(["1D", "7D", "1M", "3M", "1Y", "MAX"]);
    expect(RANGES.map((r) => RANGE_INFO[r].label)).toEqual(["1D", "7D", "1M", "3M", "1Y", "Max"]);
    expect(RANGES.map((r) => RANGE_INFO[r].days)).toEqual([1, 7, 30, 90, 365, "max"]);
    expect(parseRange("24H")).toBe("1D");
    expect(parseRange("max")).toBe("MAX");
    expect(parseRange("3M")).toBe("3M");
    expect(parseRange(["1Y", "1D"])).toBe("1Y");
    expect(parseRange("5Y")).toBe("7D");
    expect(parseRange("constructor")).toBe("7D");
    expect(parseRange(undefined)).toBe("7D");
    expect(candleQuerySchema.parse({ id: "bitcoin", range: "24H" })).toEqual({ id: "bitcoin", vs: "myr", range: "1D" });
  });

  it("builds coin links that keep a non-default unit and range", () => {
    expect(coinHref("solana", "myr")).toBe("/market/solana");
    expect(coinHref("solana", "usd")).toBe("/market/solana?vs=usd");
    expect(coinHref("solana", "idr", "1M")).toBe("/market/solana?vs=idr&range=1M");
    expect(coinHref("solana", "myr", "MAX")).toBe("/market/solana?range=MAX");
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

  it("formats rupiah the Indonesian way: dots for thousands, no decimals for big values", () => {
    expect(formatPrice(804053092, "idr")).toBe("Rp 804.053.092");
    expect(formatPrice(804053092.4, "idr")).toBe("Rp 804.053.092");
    expect(formatPrice(18369.15, "idr")).toBe("Rp 18.369");
    expect(formatPrice(150, "idr")).toBe("Rp 150");
    expect(formatPrice(42.5, "idr")).toBe("Rp 42,50");
    expect(formatPrice(0.03371, "idr")).toBe("Rp 0,0337");
    expect(formatPrice(0.0000020159, "idr")).toBe("Rp 0,000002016");
    expect(formatPrice(null, "idr")).toBe("–");
    expect(idrDecimals(100)).toBe(0);
    expect(idrDecimals(99.9)).toBe(2);
    expect(formatNumber(1234.5, "myr")).toBe("1,234.50");
    expect(formatNumber(1234.4, "idr")).toBe("1.234");
    expect(formatNumber(1234.5, "idr")).toBe("1.235");
  });

  it("formats chart numbers without cents from 1,000 up", () => {
    expect(formatChartNumber(176933.4, "myr")).toBe("176,933");
    expect(formatChartNumber(790091059.9, "idr")).toBe("790.091.060");
    expect(formatChartNumber(275.41, "usd")).toBe("275.41");
    expect(formatChartNumber(0.8239, "usd")).toBe("0.8239");
    expect(formatChartNumber(Number.NaN, "usd")).toBe("–");
  });

  it("formats coin supply compactly, ∞ when uncapped", () => {
    expect(formatSupply(20119925)).toBe("20.12M");
    expect(formatSupply(21000000)).toBe("21M");
    expect(formatSupply(1_230_000_000)).toBe("1.23B");
    expect(formatSupply(950)).toBe("950");
    expect(formatSupply(null)).toBe("–");
    expect(formatSupply(null, true)).toBe("∞");
  });

  it("formats big numbers compactly", () => {
    expect(formatCompact(39_130_000_000, "usd")).toBe("US$39.13B");
    expect(formatCompact(7_160_000_000, "myr")).toBe("RM 7.16B");
    expect(formatCompact(1_234_000_000_000, "usd")).toBe("US$1.23T");
    expect(formatCompact(812_400_000, "myr")).toBe("RM 812.40M");
    expect(formatCompact(950, "myr")).toBe("RM 950.00");
    expect(formatCompact(null, "myr")).toBe("–");
    // Rupiah: Indonesian short scales (triliun, miliar, juta).
    expect(formatCompact(15_964_050_000_000_000, "idr")).toBe("Rp 15.964,05 T");
    expect(formatCompact(812_400_000_000, "idr")).toBe("Rp 812,40 M");
    expect(formatCompact(12_300_000, "idr")).toBe("Rp 12,30 jt");
    expect(formatCompact(950_000, "idr")).toBe("Rp 950.000");
  });

  it("formats percentages with a real minus sign", () => {
    expect(formatPct(2.6)).toBe("+2.6%");
    expect(formatPct(-1.14)).toBe("−1.1%");
    expect(formatPct(22.31)).toBe("+22.3%");
    expect(formatPct(0.04)).toBe("0.0%");
    expect(formatPct(-0.04)).toBe("0.0%");
    expect(formatPct(null)).toBe("–");
    expect(formatPct(119818.67957)).toBe("+119,818.7%");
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

  it("spots tokenized stocks and offers perps only where Jupiter has them", () => {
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

describe("buy links", () => {
  const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

  it("knows the mints Splash uses", () => {
    expect(KNOWN_MINTS).toEqual({
      "usd-coin": USDC,
      tether: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
      "blox-myrc": "myrcAs6bpP2g5oGHZ3qpgrfZQAFkbo9KUHdqYDXMjGv",
    });
  });

  it("builds jup.ag links with USDC as the sell side, SOL when buying USDC", () => {
    expect(jupiterBuyUrl(JUP)).toBe(`https://jup.ag/swap?sell=${USDC}&buy=${JUP}`);
    expect(jupiterBuyUrl(USDC)).toBe(`https://jup.ag/swap?sell=So11111111111111111111111111111111111111112&buy=${USDC}`);
    for (const bad of ["", "0xbe51a5e8fa434f09663e8fb4cce79d0b2381afad", `${JUP}&buy=evil`, "JUP0", "l".repeat(40)]) expect(jupiterBuyUrl(bad)).toBeNull();
    expect(isSolanaAddress(JUP)).toBe(true);
    expect(isSolanaAddress(null)).toBe(false);
  });

  it("takes a Solana mint from CoinGecko only when it can vouch for it", () => {
    expect(solanaMintFrom("jupiter-exchange-solana", { id: "jupiter-exchange-solana", platforms: { solana: JUP, unichain: "0xbe51" } })).toBe(JUP);
    expect(solanaMintFrom("jupiter-exchange-solana", { detail_platforms: { solana: { contract_address: JUP } } })).toBe(JUP);
    // No Solana platform, an EVM address, a mismatch, or another coin's answer.
    expect(solanaMintFrom("bitcoin", { id: "bitcoin", platforms: { "": "" } })).toBeNull();
    expect(solanaMintFrom("x", { platforms: { solana: "0xbe51a5e8fa434f09663e8fb4cce79d0b2381afad" } })).toBeNull();
    expect(solanaMintFrom("x", { platforms: { solana: JUP }, detail_platforms: { solana: { contract_address: USDC } } })).toBeNull();
    expect(solanaMintFrom("x", { id: "y", platforms: { solana: JUP } })).toBeNull();
    expect(solanaMintFrom("x", null)).toBeNull();
    // Splash's own tokens must match the mints Splash uses, and no one else may claim them.
    expect(solanaMintFrom("usd-coin", { platforms: { solana: USDC } })).toBe(USDC);
    expect(solanaMintFrom("usd-coin", { platforms: { solana: JUP } })).toBeNull();
    expect(solanaMintFrom("blox-myrc", { platforms: { solana: "myrcAs6bpP2g5oGHZ3qpgrfZQAFkbo9KUHdqYDXMjGv" } })).toBe("myrcAs6bpP2g5oGHZ3qpgrfZQAFkbo9KUHdqYDXMjGv");
    expect(solanaMintFrom("fake-usdc", { platforms: { solana: USDC } })).toBeNull();
  });

  it("uses the Hata sign-up link only if it's plain https", () => {
    expect(HATA.name).toBe("Hata");
    expect(hataUrl(undefined)).toBe("https://hata.io/home");
    expect(hataUrl("")).toBe("https://hata.io/home");
    expect(hataUrl("https://hata.io/signup?ref=splash")).toBe("https://hata.io/signup?ref=splash");
    expect(hataUrl("http://hata.io/signup")).toBe("https://hata.io/home");
    expect(hataUrl("javascript:alert(1)")).toBe("https://hata.io/home");
  });
});

describe("US$ from RM", () => {
  it("reads CoinGecko's fiat rate from a stablecoin's two prices, not from a $1 assumption", () => {
    // USDC de-pegged to 0.97: the rate is still RM 4.1854 per US$.
    const fx = usdFxFrom({ "usd-coin": { usd: 0.97, myr: 0.97 * 4.1854, usd_24h_change: -3, myr_24h_change: -2.515 } })!;
    expect(fx.myrPerUsd).toBeCloseTo(4.1854, 9);
    expect(fx.change24h).toBeCloseTo(0.97485 / 0.97 - 1, 9);
    // USDC missing: fall back to USDT.
    expect(usdFxFrom({ tether: { usd: 1.001, myr: 4.19 } })).toEqual({ myrPerUsd: 4.19 / 1.001, change24h: null });
    // Nonsense is refused.
    expect(usdFxFrom({ "usd-coin": { usd: 1, myr: 0 } })).toBeNull();
    expect(usdFxFrom({ "usd-coin": { usd: 1, myr: 419 } })).toBeNull();
    expect(usdFxFrom(null)).toBeNull();
  });

  it("re-measures a 24h change in US$, or gives none rather than a wrong one", () => {
    const fx = { myrPerUsd: 4.2, change24h: 0.005 };
    expect(changeInUsd(-1.1, fx)).toBeCloseTo((0.989 / 1.005 - 1) * 100, 9);
    expect(changeInUsd(0, { myrPerUsd: 4.2, change24h: 0 })).toBe(0);
    expect(changeInUsd(-1.1, { myrPerUsd: 4.2, change24h: null })).toBeNull();
    expect(changeInUsd(null, fx)).toBeNull();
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

const cg = vi.hoisted(() => ({ fetch: vi.fn(), peek: vi.fn() }));
vi.mock("@/server/coingecko", () => ({ cgFetch: cg.fetch, cgPeek: cg.peek, FX_PATH: "/simple/price?fx" }));
/** The server's env, as these tests set it: plan and the Shariah flag only. */
const env = vi.hoisted(() => ({ COINGECKO_API_PLAN: "demo" as "demo" | "pro", SHARIAH_SCREENING_ENABLED: undefined as string | undefined }));
vi.mock("@/server/env", () => ({ serverEnv: () => env }));

const AS_OF = new Date("2026-12-05T06:00:00Z");
const ok = <T,>(value: T, stale = false, asOf = AS_OF) => ({ value, asOf, stale });
/** RM 4.1854 per US$, and the ringgit 0.5% weaker than a day ago. */
const RATE = 4.1854;
const FX = { "usd-coin": { usd: 1, myr: RATE, usd_24h_change: 0, myr_24h_change: 0.5 } };
const JUP_MINT = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

/** CoinGecko's /coins/solana, trimmed: stats per currency, HTML description, links. */
const PROFILE = {
  id: "solana",
  description: { en: 'Solana is a <a href="https://www.coingecko.com/en/categories/layer-1">blockchain</a>.' },
  categories: ["Smart Contract Platform", "Layer 1 (L1)"],
  genesis_date: null,
  hashing_algorithm: null,
  links: { homepage: ["https://solana.com/", ""], whitepaper: "javascript:alert(1)", blockchain_site: ["", "https://explorer.solana.com/"] },
  market_data: {
    high_24h: { usd: 66.2, myr: 277.1, idr: 1040066 },
    low_24h: { usd: 64.1, myr: 268.3, idr: 1011707 },
    ath: { usd: 293.31, myr: 1227.6, idr: 4600000 },
    ath_date: { usd: "2025-01-19T11:15:27.957Z" },
    ath_change_percentage: { usd: -77.6 },
    atl: { usd: 0.500801 },
    atl_date: { usd: "2020-05-11T19:35:23.449Z" },
    atl_change_percentage: { usd: 13020.4 },
    circulating_supply: 520000000,
    total_supply: 600000000,
    max_supply: null,
    max_supply_infinite: true,
  },
};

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

const paths = () => cg.fetch.mock.calls.map((c) => c[0] as string);

describe("market server", () => {
  // Braces matter: a hook that returns a function gets it called as cleanup.
  beforeEach(async () => {
    cg.fetch.mockReset();
    cg.peek.mockReset();
    cg.peek.mockReturnValue(null);
    env.COINGECKO_API_PLAN = "demo";
    env.SHARIAH_SCREENING_ENABLED = undefined;
    (await import("@/server/market")).__resetCandles();
  });
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("maps a list, drops rows without a price and foreign images", async () => {
    const { getMarketList } = await import("@/server/market");
    cg.fetch.mockResolvedValueOnce(
      ok([coin("solana", 278.12), coin("broken", 1, { current_price: null }), coin("jupiter", 1.02, { image: "https://evil.example/x.png" })]),
    );
    const r = await getMarketList("stocks", "myr");
    expect(cg.fetch).toHaveBeenCalledTimes(1);
    expect(paths()[0]).toContain("category=xstocks-ecosystem");
    expect(paths()[0]).toContain("vs_currency=myr");
    expect(cg.fetch.mock.calls[0]![1]).toEqual({ ttlMs: 60_000 });
    expect(r.rows.map((x) => x.id)).toEqual(["solana", "jupiter"]);
    expect(r.rows[0]).toMatchObject({ symbol: "SOLA", price: 278.12, change24h: -0.4, rank: 7, spark: [1, 2, 3], peg: null });
    expect(r.rows[1]!.image).toBeNull();
    expect(r).toMatchObject({ segment: "stocks", vs: "myr", stale: false, asOf: AS_OF.toISOString(), source: "CoinGecko" });
  });

  it("shows US$ from the same RM list at CoinGecko's rate: no second list call", async () => {
    const { getMarketList } = await import("@/server/market");
    const fxAt = new Date("2026-12-05T05:59:00Z");
    cg.fetch.mockImplementation(async (path: string) => {
      if (path === "/simple/price?fx") return ok(FX, false, fxAt);
      if (path.includes("vs_currency=usd")) throw new Error("should not ask for the US$ list");
      return ok([coin("bitcoin", 216978.1, { price_change_percentage_24h: -1.1 })]);
    });
    const r = await getMarketList("top", "usd");
    expect(paths().filter((p) => p.startsWith("/coins/markets"))).toHaveLength(1);
    expect(r.vs).toBe("usd");
    expect(r.rows[0]!.price).toBeCloseTo(216978.1 / RATE, 6);
    // −1.1% in RM while the ringgit weakened 0.5%: −1.59% in US$.
    expect(r.rows[0]!.change24h).toBeCloseTo((0.989 / 1.005 - 1) * 100, 6);
    expect(r.asOf).toBe(fxAt.toISOString());
  });

  it("asks CoinGecko for US$ directly when the rate isn't available", async () => {
    const { getMarketList } = await import("@/server/market");
    cg.fetch.mockImplementation(async (path: string) => {
      if (path === "/simple/price?fx") throw new Error("CoinGecko 429");
      if (path.includes("vs_currency=usd")) return ok([coin("bitcoin", 51784.66)]);
      return ok([coin("bitcoin", 216978.1)]);
    });
    const r = await getMarketList("top", "usd");
    expect(r.rows[0]!.price).toBe(51784.66);
  });

  it("peg-checks dollar stablecoins on their real US$ price and puts MYRC first, in RM", async () => {
    const { getMarketList } = await import("@/server/market");
    const older = new Date("2026-12-05T05:58:00Z");
    cg.fetch.mockImplementation(async (path: string) => {
      if (path === "/simple/price?fx") return ok(FX, true, older);
      if (path.includes("ids=blox-myrc")) return ok([coin("blox-myrc", 0.998)]);
      if (path.includes("vs_currency=usd")) throw new Error("should not ask for the US$ list");
      // USDC de-pegged to 0.97: RM 4.06 at 4.1854.
      return ok([coin("tether", 4.18), coin("usd-coin", 4.06), coin("euro-coin", 4.86)]);
    });
    for (const vs of ["myr", "usd"] as const) {
      const r = await getMarketList("stable", vs);
      expect(r.rows.map((x) => x.id)).toEqual(["blox-myrc", "tether", "usd-coin", "euro-coin"]);
      expect(r.rows[0]!.peg).toEqual({ status: "on", against: "MYR", price: 0.998 });
      expect(r.rows[0]!.price).toBe(0.998);
      expect(r.rows[1]!.peg).toMatchObject({ status: "on", against: "USD" });
      expect(r.rows[1]!.peg!.price).toBeCloseTo(4.18 / RATE, 6);
      expect(r.rows[2]!.peg).toMatchObject({ status: "off", against: "USD" });
      expect(r.rows[2]!.peg!.price).toBeCloseTo(0.97, 3);
      // Not a dollar coin: no peg claim.
      expect(r.rows[3]!.peg).toBeNull();
      // As fresh as the oldest price used, and stale if any part was.
      expect(r.stale).toBe(true);
      expect(r.asOf).toBe(older.toISOString());
    }
  });

  it("returns a coin with its profile and a Jupiter link, and 404s a coin CoinGecko doesn't list", async () => {
    const { getCoinDetail } = await import("@/server/market");
    const { ApiError } = await import("@/server/errors");
    cg.fetch.mockImplementation(async (path: string) => {
      if (path === "/simple/price?fx") return ok(FX);
      if (path.startsWith("/coins/solana?") && path.includes("market_data=true")) return ok(PROFILE);
      if (path.startsWith("/coins/solana?")) {
        expect(path).toContain("market_data=false");
        return ok({ id: "solana", platforms: { solana: "So11111111111111111111111111111111111111112" } });
      }
      if (path.includes("ids=solana")) {
        expect(path).toContain("vs_currency=myr");
        return ok([coin("solana", 275.41)]);
      }
      if (path.startsWith("/coins/not-a-coin?")) return ok({ id: "not-a-coin", platforms: {} });
      return ok([]);
    });
    const d = await getCoinDetail("solana", "usd");
    expect(d).toMatchObject({ id: "solana", rank: 7, perps: true, watchOnly: false, stock: false, vs: "usd" });
    expect(d.price).toBeCloseTo(275.41 / RATE, 6);
    expect(d.marketCap).toBeCloseTo(1e9 / RATE, 0);
    expect(d.volume24h).toBeCloseTo(3e8 / RATE, 0);
    expect(d.fdv).toBeCloseTo(2e9 / RATE, 0);
    // Profile stats come in the unit asked for, straight from CoinGecko's market data.
    expect(d.profile?.stats).toMatchObject({ ath: 293.31, high24h: 66.2, maxInfinite: true, max: null });
    expect(d.profile?.description).toBe("Solana is a blockchain.");
    expect(d.profile?.links).toEqual({ homepage: "https://solana.com/", whitepaper: null, explorer: "https://explorer.solana.com/" });
    // On by default: solana has an SC Shariah ruling (264th meeting, 12 Jan 2023).
    expect(d.shariah).toEqual({ enabled: true, ruling: { meeting: 264, date: "2023-01-12", note: null } });
    expect(d.jupiter).toEqual({
      mint: "So11111111111111111111111111111111111111112",
      url: "https://jup.ag/swap?sell=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&buy=So11111111111111111111111111111111111111112",
    });
    const mintCall = cg.fetch.mock.calls.find((c) => (c[0] as string).startsWith("/coins/solana?"));
    expect(mintCall![1]).toEqual({ ttlMs: 6 * 60 * 60 * 1000 });

    const err = await getCoinDetail("not-a-coin", "myr").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as InstanceType<typeof ApiError>).status).toBe(404);
  });

  it("reuses a fresh list row instead of asking CoinGecko for the coin again", async () => {
    const { getCoinDetail } = await import("@/server/market");
    const listAt = new Date("2026-12-05T05:59:30Z");
    cg.peek.mockImplementation((path: string) =>
      path.includes("category=stablecoins") ? { value: [coin("jupiter-exchange-solana", 3.99)], asOf: listAt, fresh: true } : null,
    );
    cg.fetch.mockImplementation(async (path: string) => {
      if (path.includes("ids=")) throw new Error("should reuse the list row");
      if (path.includes("market_data=true")) return ok({ id: "jupiter-exchange-solana" }, false, new Date("2026-12-05T06:00:30Z"));
      return ok({ id: "jupiter-exchange-solana", platforms: { solana: JUP_MINT }, detail_platforms: { solana: { contract_address: JUP_MINT } } });
    });
    const d = await getCoinDetail("jupiter-exchange-solana", "myr");
    expect(d.price).toBe(3.99);
    expect(d.asOf).toBe(listAt.toISOString());
    expect(d.stale).toBe(false);
    expect(d.jupiter?.url).toBe(`https://jup.ag/swap?sell=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&buy=${JUP_MINT}`);
  });

  it("falls back to the last good list row, marked stale, when CoinGecko won't answer", async () => {
    const { getCoinDetail } = await import("@/server/market");
    const { PriceUnavailableError } = await vi.importActual<typeof import("@/server/coingecko")>("@/server/coingecko");
    const oldAt = new Date("2026-12-05T05:40:00Z");
    cg.peek.mockImplementation((path: string) =>
      path.includes("order=market_cap_desc") && !path.includes("category=") ? { value: [coin("solana", 270)], asOf: oldAt, fresh: false } : null,
    );
    cg.fetch.mockImplementation(async () => {
      throw new PriceUnavailableError("CoinGecko 429");
    });
    const d = await getCoinDetail("solana", "myr");
    expect(d).toMatchObject({ price: 270, stale: true, asOf: oldAt.toISOString(), profile: null, jupiter: null });

    // Nothing cached at all: an honest error, not a made-up price.
    cg.peek.mockReturnValue(null);
    await expect(getCoinDetail("solana", "myr")).rejects.toBeInstanceOf(PriceUnavailableError);
  });

  it("still shows the coin when only the profile fails; a stock is buyable only with a verified mint", async () => {
    const { getCoinDetail } = await import("@/server/market");
    const NVDA = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
    let platforms: Record<string, string> = {};
    cg.fetch.mockImplementation(async (path: string) => {
      if (path.includes("market_data=true")) throw new Error("CoinGecko 429");
      if (path.startsWith("/coins/nvidia-xstock?")) return ok({ id: "nvidia-xstock", platforms });
      return ok([coin("nvidia-xstock", 556.32)]);
    });
    let d = await getCoinDetail("nvidia-xstock", "myr");
    expect(d.profile).toBeNull();
    expect(d).toMatchObject({ stock: true, watchOnly: true, jupiter: null, perps: false });

    platforms = { solana: NVDA };
    d = await getCoinDetail("nvidia-xstock", "myr");
    expect(d).toMatchObject({ stock: true, watchOnly: false, jupiter: { mint: NVDA } });
  });
  it("lists in rupiah from CoinGecko's IDR prices; peg checks stay the RM list's, MYRC stays in RM", async () => {
    const { getMarketList } = await import("@/server/market");
    cg.fetch.mockImplementation(async (path: string) => {
      if (path === "/simple/price?fx") return ok(FX);
      if (path.includes("ids=blox-myrc")) return ok([coin("blox-myrc", 0.998)]);
      if (path.includes("vs_currency=idr")) return ok([coin("tether", 18369.15), coin("usd-coin", 17000)]);
      return ok([coin("tether", 4.18), coin("usd-coin", 4.06)]);
    });
    const top = await getMarketList("top", "idr");
    expect(top.vs).toBe("idr");
    expect(paths().some((p) => p.includes("vs_currency=idr"))).toBe(true);
    expect(top.rows.map((r) => r.price)).toEqual([18369.15, 17000]);

    const stable = await getMarketList("stable", "idr");
    expect(stable.rows.map((r) => r.id)).toEqual(["blox-myrc", "tether", "usd-coin"]);
    expect(stable.rows[0]).toMatchObject({ price: 0.998, peg: { status: "on", against: "MYR" } });
    expect(stable.rows[1]).toMatchObject({ price: 18369.15, peg: { status: "on", against: "USD" } });
    expect(stable.rows[2]!.peg).toMatchObject({ status: "off", against: "USD" });
  });

  it("shows a coin in rupiah with CoinGecko's own IDR figures and stats", async () => {
    const { getCoinDetail } = await import("@/server/market");
    cg.fetch.mockImplementation(async (path: string) => {
      if (path.includes("market_data=true")) return ok(PROFILE);
      if (path.startsWith("/coins/solana?")) return ok({ id: "solana", platforms: {} });
      if (path.includes("vs_currency=idr")) return ok([coin("solana", 1026361, { market_cap: 5.3e14, total_volume: 1.85e14, fully_diluted_valuation: 6.1e14 })]);
      return ok([coin("solana", 275.41)]);
    });
    const d = await getCoinDetail("solana", "idr");
    expect(d).toMatchObject({ vs: "idr", price: 1026361, marketCap: 5.3e14, volume24h: 1.85e14, fdv: 6.1e14 });
    expect(d.profile?.stats).toMatchObject({ high24h: 1040066, low24h: 1011707, ath: 4600000, athDate: null });
  });

  it("Shariah status is only the SC's own ruling; no ruling is null, never a verdict; off hides it all", async () => {
    const { getCoinDetail, shariahEnabled, shariahScreening } = await import("@/server/market");
    // Default (unset or empty): on.
    expect(shariahEnabled()).toBe(true);
    env.SHARIAH_SCREENING_ENABLED = "";
    expect(shariahEnabled()).toBe(true);
    env.SHARIAH_SCREENING_ENABLED = "true";
    expect(shariahScreening("bitcoin")).toEqual({ enabled: true, ruling: { meeting: 234, date: "2020-07-20", note: null } });
    expect(shariahScreening("polygon-ecosystem-token").ruling?.note).toMatch(/Polygon \(MATIC\)/);
    expect(shariahScreening("dogecoin")).toEqual({ enabled: true, ruling: null });

    cg.fetch.mockImplementation(async (path: string) => (path.includes("ids=") ? ok([coin("dogecoin", 0.7)]) : ok({ id: "dogecoin" })));
    const doge = await getCoinDetail("dogecoin", "myr");
    expect(doge.shariah).toEqual({ enabled: true, ruling: null });
    expect(JSON.stringify(doge)).not.toMatch(/compliant|haram|halal/i);

    // The kill switch: nothing about Shariah, even for a ruled coin.
    env.SHARIAH_SCREENING_ENABLED = " FALSE ";
    expect(shariahEnabled()).toBe(false);
    expect(shariahScreening("bitcoin")).toEqual({ enabled: false, ruling: null });
    cg.fetch.mockImplementation(async (path: string) => (path.includes("ids=") ? ok([coin("bitcoin", 216978.1)]) : ok({ id: "bitcoin" })));
    const btc = await getCoinDetail("bitcoin", "myr");
    expect(btc.shariah).toEqual({ enabled: false, ruling: null });
  });

  it("builds candles with volume from /ohlc and /market_chart on the demo plan", async () => {
    const { getCandles } = await import("@/server/market");
    const H4 = 4 * 3600_000;
    const t0 = Date.UTC(2026, 11, 1);
    cg.fetch.mockImplementation(async (path: string, opts: { ttlMs: number }) => {
      expect(opts.ttlMs).toBe(2 * 60_000);
      if (path.includes("/ohlc?")) {
        expect(path).toBe("/coins/solana/ohlc?vs_currency=idr&days=7");
        return ok([
          [t0 + H4, 100, 110, 95, 105],
          [t0 + 2 * H4, 105, 106, 90, 92],
          [t0 + 3 * H4, 92, 99, 91, 98],
        ]);
      }
      expect(path).toBe("/coins/solana/market_chart?vs_currency=idr&days=7");
      return ok({ total_volumes: [[t0 + H4 - 1, 7], [t0 + H4, 8], [t0 + 2 * H4 - 5, 9]] });
    });
    const r = await getCandles("solana", "idr", "7D");
    expect(r).toMatchObject({ id: "solana", vs: "idr", range: "7D", intervalMs: H4, stale: false, source: "CoinGecko" });
    expect(r.candles).toEqual([
      { t: t0, o: 100, h: 110, l: 95, c: 105, v: 8 },
      { t: t0 + H4, o: 105, h: 106, l: 90, c: 92, v: 9 },
      { t: t0 + 2 * H4, o: 92, h: 99, l: 91, c: 98, v: null },
    ]);
    expect(r.change).toBeCloseTo(-2);
  });

  it("asks /ohlc/range in 180-day chunks for 1Y on Pro, and keeps candles when only volume fails", async () => {
    const { getCandles } = await import("@/server/market");
    env.COINGECKO_API_PLAN = "pro";
    const D = 86_400_000;
    cg.fetch.mockImplementation(async (path: string) => {
      if (path.includes("market_chart")) throw new Error("CoinGecko 429");
      const from = Number(/from=(\d+)/.exec(path)![1]) * 1000;
      return ok([[from + D, 1, 2, 0.5, 1.5], [from + 2 * D, 1.5, 2, 1, 1.8]]);
    });
    const r = await getCandles("bitcoin", "myr", "1Y");
    const ohlc = paths().filter((p) => p.includes("/ohlc/range"));
    expect(ohlc).toHaveLength(3);
    for (const p of ohlc) expect(p).toMatch(/^\/coins\/bitcoin\/ohlc\/range\?vs_currency=myr&from=\d+&to=\d+&interval=daily$/);
    expect(paths()).toContain("/coins/bitcoin/market_chart?vs_currency=myr&days=365&interval=daily");
    expect(r.intervalMs).toBe(D);
    expect(r.candles).toHaveLength(6);
    expect(r.candles.every((k) => k.v === null)).toBe(true);
  });

  it("falls back to the last good candles, marked stale; with none, CoinGecko's error", async () => {
    const { getCandles } = await import("@/server/market");
    const { PriceUnavailableError } = await vi.importActual<typeof import("@/server/coingecko")>("@/server/coingecko");
    cg.fetch.mockImplementation(async (path: string) =>
      path.includes("/ohlc") ? ok([[Date.UTC(2026, 11, 5), 1, 2, 0.5, 1.5]]) : ok({ total_volumes: [] }),
    );
    const good = await getCandles("solana", "myr", "1D");
    expect(good.stale).toBe(false);

    cg.fetch.mockImplementation(async () => {
      throw new PriceUnavailableError("CoinGecko 429");
    });
    const old = await getCandles("solana", "myr", "1D");
    expect(old).toMatchObject({ stale: true, candles: good.candles });
    await expect(getCandles("solana", "usd", "1D")).rejects.toBeInstanceOf(PriceUnavailableError);
  });

  it("says so when CoinGecko has no chart for a coin", async () => {
    const { getCandles } = await import("@/server/market");
    const { ApiError } = await import("@/server/errors");
    cg.fetch.mockImplementation(async (path: string) => (path.includes("/ohlc") ? ok([]) : ok({})));
    const err = await getCandles("nothing", "myr", "7D").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as InstanceType<typeof ApiError>).status).toBe(404);
  });
});

describe("searching the coin list", () => {
  // The rows the screen already has, narrowed in the browser. CoinGecko is
  // never asked again, so a search must never drop a coin for the wrong
  // reason - and must never hide the whole list for a blank query.
  const rows = [
    { id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
    { id: "ethereum", symbol: "ETH", name: "Ethereum" },
    { id: "matic-network", symbol: "POL", name: "POL (ex-MATIC)" },
  ];

  it("shows every row when the query is empty or only spaces", () => {
    expect(matchCoins(rows, "")).toHaveLength(3);
    expect(matchCoins(rows, "   ")).toHaveLength(3);
  });

  it("matches on the symbol, whatever the case", () => {
    expect(matchCoins(rows, "btc").map((r) => r.id)).toEqual(["bitcoin"]);
    expect(matchCoins(rows, "BTC").map((r) => r.id)).toEqual(["bitcoin"]);
  });

  it("matches on the name, and on part of it", () => {
    expect(matchCoins(rows, "ether").map((r) => r.id)).toEqual(["ethereum"]);
    expect(matchCoins(rows, "Bitcoin").map((r) => r.id)).toEqual(["bitcoin"]);
  });

  it("finds a renamed coin through the old ticker in its name", () => {
    expect(matchCoins(rows, "matic").map((r) => r.id)).toEqual(["matic-network"]);
  });

  it("never matches on the CoinGecko id, which hides other coins' names", () => {
    // jupiter-exchange-solana would otherwise surface under "sol".
    const jup = [{ id: "jupiter-exchange-solana", symbol: "JUP", name: "Jupiter" }];
    expect(matchCoins(jup, "sol")).toHaveLength(0);
    expect(matchCoins(rows, "network")).toHaveLength(0);
  });

  it("ignores surrounding whitespace", () => {
    expect(matchCoins(rows, "  sol  ")).toHaveLength(0);
    expect(matchCoins(rows, "  btc  ").map((r) => r.id)).toEqual(["bitcoin"]);
  });

  it("returns nothing when nothing matches, rather than everything", () => {
    expect(matchCoins(rows, "zzzz")).toHaveLength(0);
  });

  it("keeps the order it was given, so rank is not reshuffled by typing", () => {
    expect(matchCoins(rows, "o").map((r) => r.id)).toEqual(["bitcoin", "matic-network"]);
  });
});
