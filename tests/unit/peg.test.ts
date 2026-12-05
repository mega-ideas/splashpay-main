import { afterEach, describe, expect, it, vi } from "vitest";
import { RATE_SCALE, priceToFixed } from "@/lib/money";
import { downsample, evaluatePeg, formatBps, pegLine, pegVerdict, signedDeviationBps } from "@/lib/peg";
import { chartPrices, getPegCheck, pegCoin } from "@/server/peg";
import { __resetCoinGeckoCache } from "@/server/coingecko";

const fx = (n: number) => priceToFixed(n);
/** 7 days of hourly prices around `around`, jittering by `jitter` either way. */
const week = (around: number, jitter: number) => Array.from({ length: 168 }, (_, i) => fx(around + (i % 2 ? jitter : -jitter)));

describe("peg math (integer bps)", () => {
  it("signed deviation from 1.00", () => {
    expect(signedDeviationBps(fx(1.0123), RATE_SCALE)).toBe(123);
    expect(signedDeviationBps(fx(0.995), RATE_SCALE)).toBe(-50);
    expect(signedDeviationBps(RATE_SCALE, RATE_SCALE)).toBe(0);
  });

  it("formats bps without floats", () => {
    expect(formatBps(100)).toBe("1.00%");
    expect(formatBps(123)).toBe("1.23%");
    expect(formatBps(-7)).toBe("-0.07%");
    expect(() => formatBps(1.5)).toThrow();
  });

  it("peg line in the coin's own currency", () => {
    expect(pegLine("MYRC", "MYR", fx(1))).toBe("1 MYRC = RM 1.000");
    expect(pegLine("USDC", "USD", fx(0.99987))).toBe("1 USDC = US$ 1.000");
    expect(pegLine("USDT", "USD", fx(1.0016))).toBe("1 USDT = US$ 1.002");
  });

  it("downsample keeps the ends", () => {
    const xs = Array.from({ length: 100 }, (_, i) => i);
    const d = downsample(xs, 10);
    expect(d).toHaveLength(10);
    expect(d[0]).toBe(0);
    expect(d[9]).toBe(99);
    expect(downsample([1, 2, 3], 10)).toEqual([1, 2, 3]);
  });
});

describe("evaluatePeg", () => {
  it("held: every sample within ±1%", () => {
    const r = evaluatePeg({ history: week(1, 0.002), current: fx(1.001) });
    expect(r.status).toBe("held");
    expect(r.maxBps).toBe(20);
    expect(r.currentBps).toBe(10);
    expect(r.samples).toBe(168);
    expect(r.series.length).toBeLessThanOrEqual(42);
  });

  it("exactly 1% is still held; past it is off-peg", () => {
    expect(evaluatePeg({ history: week(1, 0.01), current: fx(1) }).status).toBe("held");
    const off = evaluatePeg({ history: [...week(1, 0.001), fx(0.985)], current: fx(1) });
    expect(off.status).toBe("off-peg");
    expect(off.maxBps).toBe(150);
  });

  it("a current price off the peg counts even if history held", () => {
    expect(evaluatePeg({ history: week(1, 0.001), current: fx(1.02) }).status).toBe("off-peg");
  });

  it("too little history is unavailable, never 'held'", () => {
    expect(evaluatePeg({ history: [fx(1), fx(1)], current: fx(1) }).status).toBe("unavailable");
    expect(evaluatePeg({ history: [], current: null })).toMatchObject({ status: "unavailable", maxBps: null, currentBps: null });
  });

  it("verdict copy", () => {
    expect(pegVerdict({ status: "held", maxBps: 20, days: 7, bandBps: 100, reason: null })).toBe("Held within ±1.00% of its peg · last 7 days");
    expect(pegVerdict({ status: "off-peg", maxBps: 150, days: 7, bandBps: 100, reason: null })).toBe("Moved 1.50% from its peg in the last 7 days");
    expect(pegVerdict({ status: "unavailable", maxBps: null, days: 7, bandBps: 100, reason: "CoinGecko didn't answer." })).toBe(
      "CoinGecko didn't answer.",
    );
  });
});

describe("server peg check", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    __resetCoinGeckoCache();
  });

  it("knows MYRC, USDC and USDT, any case", () => {
    expect(pegCoin("myrc").coin).toMatchObject({ id: "blox-myrc", vs: "myr", peg: "MYR" });
    expect(pegCoin("USDC").coin).toMatchObject({ id: "usd-coin", vs: "usd" });
    expect(pegCoin("usdt").coin).toMatchObject({ id: "tether", vs: "usd" });
    expect(() => pegCoin("SOL")).toThrow();
  });

  it("chart prices sorted oldest first, junk dropped", () => {
    expect(chartPrices({ prices: [[3, 1.001], [1, 0.999], [2, Number.NaN]] })).toEqual([fx(0.999), fx(1.001)]);
    expect(chartPrices(null)).toEqual([]);
  });

  it("MYRC: /simple/price and 7-day market_chart in MYR", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        urls.push(url);
        if (url.includes("/simple/price")) return Response.json({ "blox-myrc": { myr: 1.001, last_updated_at: 1 } });
        if (url.includes("/coins/blox-myrc/market_chart")) return Response.json({ prices: week(1, 0.003).map((p, i) => [i * 3_600_000, Number(p) / 1e8]) });
        return new Response("no", { status: 404 });
      }),
    );
    const r = await getPegCheck("MYRC");
    expect(urls.some((u) => u.includes("/simple/price?ids=blox-myrc&vs_currencies=myr"))).toBe(true);
    expect(urls.some((u) => u.includes("/coins/blox-myrc/market_chart?vs_currency=myr&days=7"))).toBe(true);
    expect(r).toMatchObject({ symbol: "MYRC", peg: "MYR", status: "held", price: "100100000", maxBps: 30, source: "CoinGecko", reason: null });
  });

  it("falls back to the by-contract endpoints when the id fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("/simple/token_price/solana")) return Response.json({ myrcAs6bpP2g5oGHZ3qpgrfZQAFkbo9KUHdqYDXMjGv: { myr: 0.998 } });
        if (url.includes("/coins/solana/contract/")) return Response.json({ prices: week(1, 0.001).map((p, i) => [i, Number(p) / 1e8]) });
        return new Response("gone", { status: 404 });
      }),
    );
    const r = await getPegCheck("MYRC");
    expect(r.status).toBe("held");
    expect(r.price).toBe("99800000");
  });

  it("says so honestly when CoinGecko is down", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    const r = await getPegCheck("USDT");
    expect(r.status).toBe("unavailable");
    expect(r.price).toBeNull();
    expect(r.reason).toMatch(/CoinGecko didn't answer/);
  });
});
