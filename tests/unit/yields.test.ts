import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  COMPARE_ONLY_COUNT,
  EARN_BLOCK_TEXT,
  EXAMPLE_PRINCIPAL_SEN,
  JUPITER_LEND_USDC,
  RISK_MEANING,
  RISK_ORDER,
  PRICED_POOLS, VAULTS,
  compactUsd,
  dailyEarnBase,
  dailyEarnSen,
  earnBlock,
  exampleEstimateText,
  rateDisplay,
  updatedAgo,
  yearlyEarnSen,
  yieldsAsOf,
  filterVaults,
  groupByRisk,
  pctToBps,
  rateText,
  summariseChart,
  vaultBySlug,
} from "@/lib/yields";
import { __resetYieldsCache, getVaultYields } from "@/server/yields";

const NOW = Date.parse("2026-12-05T12:00:00Z");
const day = (n: number) => new Date(NOW - n * 86_400_000).toISOString();

describe("vault list", () => {
  it("has exactly one actionable vault: Jupiter Lend USDC", () => {
    expect(VAULTS.filter((v) => v.actionable).map((v) => v.slug)).toEqual([JUPITER_LEND_USDC]);
  });

  it("uses unique slugs that can't shadow the Grow sub-routes", () => {
    const slugs = VAULTS.map((v) => v.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of ["explore", "earn", "funds"]) expect(slugs).not.toContain(s);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9-]+$/);
  });

  it("finds a vault by slug and nothing else", () => {
    expect(vaultBySlug(JUPITER_LEND_USDC)?.name).toBe("Jupiter Lend USDC");
    expect(vaultBySlug("made-up")).toBeNull();
  });
});

describe("DeFiLlama chart summary", () => {
  it("takes the latest point as now, the 30-day mean, and TVL", () => {
    const y = summariseChart(
      [
        { timestamp: day(60), apy: 50, tvlUsd: 1 }, // older than 30 days: not in the mean
        { timestamp: day(10), apy: 4, tvlUsd: 900 },
        { timestamp: day(0), apy: 5, tvlUsd: 1_000.4 },
      ],
      NOW,
    );
    expect(y).toEqual({ apyBps: 500, apy30dBps: 450, tvlUsd: 1000, asOf: day(0) });
  });

  it("never invents a number: empty, dead or broken series are unavailable", () => {
    expect(summariseChart([], NOW).apyBps).toBeNull();
    expect(summariseChart([{ timestamp: day(30), apy: 4 }], NOW).apyBps).toBeNull(); // stale series
    const broken = summariseChart([{ timestamp: day(0), apy: null, tvlUsd: -5 }], NOW);
    expect(broken.apyBps).toBeNull();
    expect(broken.apy30dBps).toBeNull();
    expect(broken.tvlUsd).toBeNull();
  });

  it("converts percent to basis points and rejects nonsense", () => {
    expect(pctToBps(4.4567)).toBe(446);
    expect(pctToBps(0)).toBe(0);
    expect(pctToBps(-1)).toBeNull();
    expect(pctToBps(Number.NaN)).toBeNull();
    expect(pctToBps("4")).toBeNull();
    expect(pctToBps(5000)).toBeNull();
  });
});

describe("filters, grouping and display", () => {
  it("hides higher-risk vaults until asked, and filters by asset or risk", () => {
    expect(filterVaults(VAULTS, "all", false).some((v) => v.risk === "higher")).toBe(false);
    expect(filterVaults(VAULTS, "all", true)).toHaveLength(VAULTS.length);
    expect(filterVaults(VAULTS, "USDT", true).every((v) => v.asset === "USDT")).toBe(true);
    expect(filterVaults(VAULTS, "lower", true).every((v) => v.risk === "lower")).toBe(true);
  });

  it("groups lower, medium, higher in that order and drops empty groups", () => {
    // The real list is Jupiter Lend USDC alone (round 1), so only "lower" is left.
    expect(groupByRisk(VAULTS).map((g) => g.risk)).toEqual(["lower"]);
    const mixed = [
      { ...VAULTS[0]!, slug: "a", risk: "higher" as const },
      { ...VAULTS[0]!, slug: "b", risk: "lower" as const },
      { ...VAULTS[0]!, slug: "c", risk: "medium" as const },
    ];
    expect(groupByRisk(mixed).map((g) => g.risk)).toEqual(["lower", "medium", "higher"]);
    expect(groupByRisk(filterVaults(mixed, "lower", true)).map((g) => g.risk)).toEqual(["lower"]);
  });

  it("formats rates, or says unavailable", () => {
    expect(rateText(447)).toBe("4.47%");
    expect(rateText(null)).toBe("unavailable");
    expect(rateText(undefined)).toBe("unavailable");
  });

  it("formats TVL compactly with integer rounding", () => {
    expect(compactUsd(445_455_157)).toBe("US$ 445.5M");
    expect(compactUsd(14_000_000n)).toBe("US$ 14M");
    expect(compactUsd(1_950)).toBe("US$ 2K");
    expect(compactUsd(2_300_000_000)).toBe("US$ 2.3B");
    expect(compactUsd(999)).toBe("US$ 999");
    expect(compactUsd(null)).toBe("unavailable");
  });

  it("estimates a day's earnings in integer base units", () => {
    // 200 USDC at 3.65% a year = 0.02 USDC a day.
    expect(dailyEarnBase(200_000_000n, 365)).toBe(20_000n);
    expect(dailyEarnBase(0n, 365)).toBe(0n);
    expect(dailyEarnBase(1_000_000n, -5)).toBe(0n);
  });
});

describe("RM estimates (integer sen)", () => {
  it("estimates a year on RM 1,000, rounded down to the sen", () => {
    expect(EXAMPLE_PRINCIPAL_SEN).toBe(100_000n);
    // RM 1,000 at 3.25% = RM 32.50.
    expect(yearlyEarnSen(EXAMPLE_PRINCIPAL_SEN, 325)).toBe(3_250n);
    // RM 1,000 at 4.47% = RM 44.70.
    expect(yearlyEarnSen(EXAMPLE_PRINCIPAL_SEN, 447)).toBe(4_470n);
    // RM 0.33 at 3.33% = 1.0989 sen -> 1 sen (never rounds up).
    expect(yearlyEarnSen(33n, 333)).toBe(1n);
    expect(typeof yearlyEarnSen(EXAMPLE_PRINCIPAL_SEN, 325)).toBe("bigint");
  });

  it("is zero for nothing, a zero or negative rate, or a broken rate", () => {
    expect(yearlyEarnSen(0n, 325)).toBe(0n);
    expect(yearlyEarnSen(-100n, 325)).toBe(0n);
    expect(yearlyEarnSen(100_000n, 0)).toBe(0n);
    expect(yearlyEarnSen(100_000n, -5)).toBe(0n);
    expect(yearlyEarnSen(100_000n, Number.NaN)).toBe(0n);
    expect(dailyEarnSen(100_000n, Number.POSITIVE_INFINITY)).toBe(0n);
  });

  it("stays exact for large balances (no float)", () => {
    // RM 90 trillion at 5%: beyond 2^53 sen, still exact.
    const big = 9_000_000_000_000_000n;
    expect(yearlyEarnSen(big, 500)).toBe(450_000_000_000_000n);
  });

  it("estimates a day in sen", () => {
    // RM 838.00 (200 USDC at 4.19) at 3.25%: 7.46 sen a day -> 7 sen.
    expect(dailyEarnSen(83_800n, 325)).toBe(7n);
    // RM 3,650 at 3.65% = RM 0.365... a day: 36 sen.
    expect(dailyEarnSen(365_000n, 365)).toBe(36n);
    expect(dailyEarnSen(1n, 325)).toBe(0n);
  });

  it("says the example estimate in words", () => {
    expect(exampleEstimateText(325)).toBe("About RM 32.50 a year on RM 1,000 at today's rate");
    expect(exampleEstimateText(0)).toBe("About RM 0.00 a year on RM 1,000 at today's rate");
  });
});

describe("rate display: one meaning everywhere", () => {
  it("puts the 30-day average big and today's rate small", () => {
    expect(rateDisplay(447, 325)).toEqual({ big: "4.47%", small: "Today 3.25%", isAverage: true });
    expect(rateDisplay(447, null)).toEqual({ big: "4.47%", small: "30-day avg", isAverage: true });
  });

  it("falls back to today's rate, labelled, and never invents a number", () => {
    expect(rateDisplay(null, 325)).toEqual({ big: "3.25%", small: "Today · no 30-day avg yet", isAverage: false });
    expect(rateDisplay(null, undefined)).toEqual({ big: "unavailable", small: "", isAverage: false });
    expect(rateDisplay(Number.NaN, null).big).toBe("unavailable");
  });
});

describe("why Earn buttons are off", () => {
  const ok = { loading: false, error: false, live: true, signedIn: true, signInConfigured: true, positionBase: 1n };
  it("is null when everything works", () => {
    expect(earnBlock(ok)).toBeNull();
  });
  it("gives the most important reason first", () => {
    expect(earnBlock({ ...ok, loading: true, error: true })).toEqual({ kind: "loading" });
    expect(earnBlock({ ...ok, error: true, live: false })).toEqual({ kind: "error" });
    expect(earnBlock({ ...ok, live: false, signedIn: false })).toEqual({ kind: "mainnet" });
    expect(earnBlock({ ...ok, signedIn: false })).toEqual({ kind: "signin" });
    expect(earnBlock({ ...ok, signedIn: false, signInConfigured: false })).toEqual({ kind: "no-signin" });
    expect(earnBlock({ ...ok, positionBase: 0n })).toEqual({ kind: "no-position" });
  });
  it("speaks to users, not developers", () => {
    expect(EARN_BLOCK_TEXT.mainnet).toBe("Earn works on mainnet only");
    expect(EARN_BLOCK_TEXT.signin).toBe("Sign in to add USDC");
    expect(EARN_BLOCK_TEXT["no-signin"]).toBe("Sign-in is unavailable right now");
    for (const t of Object.values(EARN_BLOCK_TEXT)) expect(t).not.toMatch(/NEXT_PUBLIC|PRIVY|env/i);
  });
});

describe("explore extras", () => {
  it("counts the compare-only vaults from the real list", () => {
    expect(COMPARE_ONLY_COUNT).toBe(VAULTS.length - 1);
  });

  it("explains every risk tier", () => {
    for (const r of RISK_ORDER) expect(RISK_MEANING[r].length).toBeGreaterThan(20);
  });

  it("takes the newest DeFiLlama point as the data time", () => {
    const res = {
      asOf: day(0),
      vaults: [{ asOf: day(2) }, { asOf: null }, { asOf: day(1) }] as never,
    };
    expect(yieldsAsOf(res)).toBe(day(1));
    expect(yieldsAsOf({ asOf: day(0), vaults: [] })).toBe(day(0));
    expect(yieldsAsOf(null)).toBeNull();
  });

  it("says how old the data is", () => {
    const at = (ms: number) => new Date(NOW - ms).toISOString();
    expect(updatedAgo(at(20_000), NOW)).toBe("updated just now");
    expect(updatedAgo(at(5 * 60_000), NOW)).toBe("updated 5 min ago");
    expect(updatedAgo(at(2 * 3_600_000 + 59_000), NOW)).toBe("updated 2h ago");
    expect(updatedAgo(at(3 * 86_400_000), NOW)).toBe("updated 3d ago");
    expect(updatedAgo(at(-60_000), NOW)).toBe("updated just now");
    expect(updatedAgo("nope", NOW)).toBeNull();
    expect(updatedAgo(null, NOW)).toBeNull();
  });
});

describe("server: DeFiLlama with cache and last-good fallback", () => {
  const chart = (apy: number) => ({ status: "success", data: [{ timestamp: new Date().toISOString(), apy, tvlUsd: 1_000_000 }] });

  beforeEach(() => __resetYieldsCache());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("fetches one chart per priced pool, vaults and Earn-more venues alike", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify(chart(4)), { status: 200 });
    });
    const r = await getVaultYields();
    expect(r.available).toBe(true);
    expect(r.stale).toBe(false);
    expect(r.vaults).toHaveLength(VAULTS.length);
    expect(r.vaults.every((v) => v.apyBps === 400)).toBe(true);
    // One request per pool across both lists. Jupiter Lend USDC is a vault
    // and a venue, so the union is what gets fetched - never the same pool
    // twice in a round.
    expect(urls).toHaveLength(PRICED_POOLS.length);
    expect(new Set(urls).size).toBe(PRICED_POOLS.length);
    expect(Object.keys(r.rates).sort()).toEqual([...PRICED_POOLS].sort());
    expect(urls.every((u) => u.startsWith("https://yields.llama.fi/chart/"))).toBe(true);
  });

  it("serves the cache within the hour without refetching", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls++;
      return new Response(JSON.stringify(chart(4)), { status: 200 });
    });
    await getVaultYields();
    await getVaultYields();
    expect(calls).toBe(PRICED_POOLS.length);
  });

  it("falls back to the last good numbers, marked stale, when DeFiLlama fails", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date());
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify(chart(4)), { status: 200 }));
    await getVaultYields();
    vi.setSystemTime(new Date(Date.now() + 2 * 3600_000));
    vi.stubGlobal("fetch", async () => {
      throw new Error("down");
    });
    const r = await getVaultYields();
    expect(r.available).toBe(true);
    expect(r.stale).toBe(true);
    expect(r.vaults[0]?.apyBps).toBe(400);
  });

  it("with no good copy at all, every rate is null and it says so", async () => {
    vi.stubGlobal("fetch", async () => new Response("nope", { status: 500 }));
    const r = await getVaultYields();
    expect(r.available).toBe(false);
    expect(r.vaults.every((v) => v.apyBps === null && v.apy30dBps === null)).toBe(true);
  });
});
