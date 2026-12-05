import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  JUPITER_LEND_USDC,
  VAULTS,
  compactUsd,
  dailyEarnBase,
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
    const groups = groupByRisk(VAULTS);
    expect(groups.map((g) => g.risk)).toEqual(["lower", "medium", "higher"]);
    expect(groupByRisk(filterVaults(VAULTS, "lower", true)).map((g) => g.risk)).toEqual(["lower"]);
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

describe("server: DeFiLlama with cache and last-good fallback", () => {
  const chart = (apy: number) => ({ status: "success", data: [{ timestamp: new Date().toISOString(), apy, tvlUsd: 1_000_000 }] });

  beforeEach(() => __resetYieldsCache());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("fetches one chart per vault from yields.llama.fi", async () => {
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
    expect(urls).toHaveLength(VAULTS.length);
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
    expect(calls).toBe(VAULTS.length);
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
