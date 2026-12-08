import { describe, expect, it } from "vitest";
import {
  CANDLE_TTL_MS,
  CHART_VALUE_SAFE,
  DAY_MS,
  HOUR_MS,
  MINUTE_MS,
  buildCandles,
  candleChange,
  candleQuery,
  candlesChange,
  formatCandleTime,
  formatTick,
  inferIntervalMs,
  parseOhlc,
  parseVolumes,
  rangeChunks,
  toChartTime,
  tzOffsetSec,
  volumeDivisor,
} from "@/lib/candles";
import { RANGES, zoneFor, type Candle } from "@/lib/market";

// Candles for the coin chart: which CoinGecko calls each range needs on each
// plan, and turning the answers into candles with volume.

const NOW = Date.UTC(2026, 11, 5, 14, 37, 12); // 5 Dec 2026, 14:37:12 UTC
const NOW_HOUR_S = Date.UTC(2026, 11, 5, 14) / 1000;
const DAY_S = 86_400;

describe("range → CoinGecko query", () => {
  it("on Pro: 30 min for 1D, hourly for 7D and 1M, daily /ohlc/range for 3M and 1Y, 4-day for Max", () => {
    const q = (r: (typeof RANGES)[number]) => candleQuery("bitcoin", "myr", r, "pro", NOW);
    expect(q("1D")).toEqual({
      ohlc: ["/coins/bitcoin/ohlc?vs_currency=myr&days=1"],
      volume: "/coins/bitcoin/market_chart?vs_currency=myr&days=1",
      intervalMs: 30 * MINUTE_MS,
      ttlMs: 45_000,
    });
    expect(q("7D")).toMatchObject({
      ohlc: ["/coins/bitcoin/ohlc?vs_currency=myr&days=7&interval=hourly"],
      volume: "/coins/bitcoin/market_chart?vs_currency=myr&days=7&interval=hourly",
      intervalMs: HOUR_MS,
    });
    expect(q("1M")).toMatchObject({ ohlc: ["/coins/bitcoin/ohlc?vs_currency=myr&days=30&interval=hourly"], intervalMs: HOUR_MS });
    expect(q("3M")).toMatchObject({
      ohlc: [`/coins/bitcoin/ohlc/range?vs_currency=myr&from=${NOW_HOUR_S - 90 * DAY_S}&to=${NOW_HOUR_S}&interval=daily`],
      volume: "/coins/bitcoin/market_chart?vs_currency=myr&days=90&interval=daily",
      intervalMs: DAY_MS,
    });
    // 365 days at no more than 180 per call: three calls, oldest first, meeting end to end.
    expect(q("1Y").ohlc).toEqual([
      `/coins/bitcoin/ohlc/range?vs_currency=myr&from=${NOW_HOUR_S - 365 * DAY_S}&to=${NOW_HOUR_S - 360 * DAY_S}&interval=daily`,
      `/coins/bitcoin/ohlc/range?vs_currency=myr&from=${NOW_HOUR_S - 360 * DAY_S}&to=${NOW_HOUR_S - 180 * DAY_S}&interval=daily`,
      `/coins/bitcoin/ohlc/range?vs_currency=myr&from=${NOW_HOUR_S - 180 * DAY_S}&to=${NOW_HOUR_S}&interval=daily`,
    ]);
    expect(q("MAX")).toMatchObject({
      ohlc: ["/coins/bitcoin/ohlc?vs_currency=myr&days=max"],
      volume: "/coins/bitcoin/market_chart?vs_currency=myr&days=max&interval=daily",
      intervalMs: 4 * DAY_MS,
    });
  });

  it("never asks Pro for days=365&interval=daily, which CoinGecko refuses", () => {
    for (const r of RANGES) for (const p of candleQuery("x", "usd", r, "pro", NOW).ohlc) expect(p).not.toMatch(/days=365&interval=daily/);
  });

  it("on the demo plan: plain /ohlc only, no interval and no /ohlc/range", () => {
    const sizes = RANGES.map((r) => {
      const q = candleQuery("solana", "idr", r, "demo", NOW);
      expect(q.ohlc).toHaveLength(1);
      expect(q.ohlc[0]).not.toMatch(/interval=|\/range/);
      expect(q.volume).not.toMatch(/interval=/);
      return [q.ohlc[0], q.intervalMs];
    });
    expect(sizes).toEqual([
      ["/coins/solana/ohlc?vs_currency=idr&days=1", 30 * MINUTE_MS],
      ["/coins/solana/ohlc?vs_currency=idr&days=7", 4 * HOUR_MS],
      ["/coins/solana/ohlc?vs_currency=idr&days=30", 4 * HOUR_MS],
      ["/coins/solana/ohlc?vs_currency=idr&days=90", 4 * DAY_MS],
      ["/coins/solana/ohlc?vs_currency=idr&days=365", 4 * DAY_MS],
      ["/coins/solana/ohlc?vs_currency=idr&days=max", 4 * DAY_MS],
    ]);
  });

  it("keeps the /ohlc/range path (the cache key) still within the hour", () => {
    const a = candleQuery("bitcoin", "usd", "3M", "pro", Date.UTC(2026, 11, 5, 14, 0, 1));
    const b = candleQuery("bitcoin", "usd", "3M", "pro", Date.UTC(2026, 11, 5, 14, 59, 59));
    expect(a.ohlc).toEqual(b.ohlc);
  });

  it("caches short ranges briefly and long ranges longer", () => {
    expect(CANDLE_TTL_MS["1D"]).toBeGreaterThanOrEqual(30_000);
    expect(CANDLE_TTL_MS["1D"]).toBeLessThanOrEqual(60_000);
    const ttls = RANGES.map((r) => CANDLE_TTL_MS[r]);
    expect([...ttls].sort((x, y) => x - y)).toEqual(ttls);
  });

  it("encodes the coin id in the path", () => {
    expect(candleQuery("a b", "usd", "1D", "demo", NOW).ohlc[0]).toBe("/coins/a%20b/ohlc?vs_currency=usd&days=1");
  });
});

describe("rangeChunks", () => {
  it("splits a span into pieces no longer than the limit, oldest first", () => {
    expect(rangeChunks(0, 10, 4)).toEqual([
      [0, 2],
      [2, 6],
      [6, 10],
    ]);
    expect(rangeChunks(0, 8, 4)).toEqual([
      [0, 4],
      [4, 8],
    ]);
    expect(rangeChunks(5, 6, 100)).toEqual([[5, 6]]);
    expect(rangeChunks(6, 6, 4)).toEqual([]);
    expect(rangeChunks(0, 6, 0)).toEqual([]);
  });
});

describe("parsing CoinGecko's answers", () => {
  it("keeps only sane candles, sorted, with later chunks winning on overlap", () => {
    const rows = parseOhlc(
      [
        [3000, 1, 2, 0.5, 1.5],
        [1000, 1, 2, 0.5, 1.5],
        [2000, 1, 2, 0.5, 1.5],
        [4000, 1, 0.9, 0.5, 1.5], // high below the close
        [5000, 1, 2, 1.2, 1.5], // low above the open
        [6000, 0, 2, 0, 1], // zero
        [7000, 1, 2, Number.NaN, 1],
        [8000, 1, 2],
        "junk",
      ],
      [[3000, 1.1, 2.1, 0.6, 1.6]],
      null,
    );
    expect(rows).toEqual([
      [1000, 1, 2, 0.5, 1.5],
      [2000, 1, 2, 0.5, 1.5],
      [3000, 1.1, 2.1, 0.6, 1.6],
    ]);
    expect(parseOhlc({ error: "nope" })).toEqual([]);
  });

  it("reads total_volumes, sorted, and drops nonsense", () => {
    expect(parseVolumes({ total_volumes: [[2, 20], [1, 10], [3, -1], [4, Number.NaN], ["x", 1]] })).toEqual([
      [1, 10],
      [2, 20],
    ]);
    expect(parseVolumes({})).toEqual([]);
    expect(parseVolumes(null)).toEqual([]);
  });

  it("works out the candle size from the data, snapped to CoinGecko's sizes", () => {
    const every = (ms: number, n = 5) => Array.from({ length: n }, (_, i) => i * ms);
    expect(inferIntervalMs(every(30 * MINUTE_MS), DAY_MS)).toBe(30 * MINUTE_MS);
    expect(inferIntervalMs(every(HOUR_MS), DAY_MS)).toBe(HOUR_MS);
    expect(inferIntervalMs(every(4 * DAY_MS), HOUR_MS)).toBe(4 * DAY_MS);
    // A gap or a short last candle doesn't change the answer.
    expect(inferIntervalMs([0, DAY_MS, 2 * DAY_MS, 5 * DAY_MS, 5 * DAY_MS + 3 * HOUR_MS, 6 * DAY_MS + 3 * HOUR_MS], HOUR_MS)).toBe(DAY_MS);
    expect(inferIntervalMs([1000], HOUR_MS)).toBe(HOUR_MS);
    expect(inferIntervalMs([], 4 * HOUR_MS)).toBe(4 * HOUR_MS);
  });
});

describe("buildCandles", () => {
  const H = HOUR_MS;

  it("opens each candle one interval before CoinGecko's close stamp", () => {
    const c = buildCandles([[2 * H, 1, 2, 0.5, 1.5]], [], H);
    expect(c).toEqual([{ t: H, o: 1, h: 2, l: 0.5, c: 1.5, v: null }]);
  });

  it("gives each candle the last 24h-volume sample inside (open, close], never a sum", () => {
    const ohlc = [
      [H, 1, 1, 1, 1],
      [2 * H, 1, 1, 1, 1],
      [3 * H, 1, 1, 1, 1],
      [4 * H, 1, 1, 1, 1],
    ] as Array<[number, number, number, number, number]>;
    const vols: Array<[number, number]> = [
      [-5, 100], // before the first candle: ignored
      [0, 101], // exactly at the first open: belongs to the candle before, so ignored
      [H / 2, 102],
      [H, 103], // at the first close: counts for the first candle
      [H + 1, 104],
      [2 * H - 1, 105],
      // nothing in the third candle
      [4 * H, 106],
      [5 * H, 107], // after the last close: ignored
    ];
    expect(buildCandles(ohlc, vols, H).map((k) => k.v)).toEqual([103, 105, null, 106]);
  });
});

describe("changes", () => {
  const k = (o: number, c: number): Candle => ({ t: 0, o, h: Math.max(o, c), l: Math.min(o, c), c, v: null });

  it("over the range: first open to last close", () => {
    expect(candlesChange([k(100, 120), k(120, 90), k(90, 110)])).toBeCloseTo(10);
    expect(candlesChange([])).toBeNull();
  });

  it("for one candle: from the previous close, else from its own open", () => {
    expect(candleChange(k(100, 102), k(90, 100))).toBeCloseTo(2);
    expect(candleChange(k(100, 95))).toBeCloseTo(-5);
    expect(candleChange(k(100, 95), null)).toBeCloseTo(-5);
  });
});

describe("time zones and labels", () => {
  it("agrees with the zone database: MYT is UTC+8 and WIB UTC+7, all year", () => {
    for (const ms of [Date.UTC(2026, 0, 15), Date.UTC(2026, 6, 15), NOW]) {
      expect(tzOffsetSec("Asia/Kuala_Lumpur", ms)).toBe(zoneFor("myr").offsetSec);
      expect(tzOffsetSec("Asia/Jakarta", ms)).toBe(zoneFor("idr").offsetSec);
      expect(tzOffsetSec("Asia/Bangkok", ms)).toBe(zoneFor("thb").offsetSec);
      expect(tzOffsetSec("Asia/Singapore", ms)).toBe(zoneFor("sgd").offsetSec);
      expect(tzOffsetSec("Asia/Manila", ms)).toBe(zoneFor("php").offsetSec);
    }
    expect(tzOffsetSec("UTC", NOW)).toBe(0);
  });

  it("shifts chart times to wall-clock seconds", () => {
    expect(toChartTime(1_000_999, 28800)).toBe(1000 + 28800);
  });

  it("labels a candle by when it opened, in the zone", () => {
    const t = Date.UTC(2026, 11, 5, 6, 30); // 14:30 in Kuala Lumpur, 13:30 in Jakarta
    expect(formatCandleTime(t, 30 * MINUTE_MS, 28800)).toBe("Sat 5 Dec, 14:30");
    expect(formatCandleTime(t, HOUR_MS, 25200)).toBe("Sat 5 Dec, 13:30");
    // Late evening UTC is already the next day in Malaysia.
    expect(formatCandleTime(Date.UTC(2026, 11, 31, 17), 30 * MINUTE_MS, 28800)).toBe("Fri 1 Jan, 01:00");
    expect(formatCandleTime(Date.UTC(2009, 0, 3), DAY_MS, 0)).toBe("3 Jan 2009");
    expect(formatCandleTime(Number.NaN, DAY_MS, 0)).toBe("–");
  });

  it("labels axis ticks from wall-clock chart times", () => {
    const s = toChartTime(Date.UTC(2026, 11, 5, 6, 30), 28800);
    expect(formatTick(s, "time")).toBe("14:30");
    expect(formatTick(s, "day")).toBe("5 Dec");
    expect(formatTick(s, "month")).toBe("Dec");
    expect(formatTick(s, "year")).toBe("2026");
  });
});

describe("volume bars", () => {
  it("scale rupiah-sized volumes into the chart's safe range, and leave the rest alone", () => {
    expect(volumeDivisor([3e8, null, 4.9e11])).toBe(1);
    expect(volumeDivisor([CHART_VALUE_SAFE])).toBe(1);
    const big = [3.47e14, 1.2e14, null];
    const d = volumeDivisor(big);
    expect(d).toBe(1000);
    for (const v of big) if (v !== null) expect(v / d).toBeLessThanOrEqual(CHART_VALUE_SAFE);
    expect(volumeDivisor([])).toBe(1);
  });
});
