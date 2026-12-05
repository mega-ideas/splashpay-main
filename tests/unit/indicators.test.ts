import { describe, expect, it } from "vitest";
import { bollinger, ema, macd, nearest, rsi, sma, trendSegment } from "@/lib/indicators";

// Indicator maths for the full-screen chart. Display only.

const ramp = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const close = (a: number | null, b: number, digits = 2) => {
  expect(a).not.toBeNull();
  expect(a!).toBeCloseTo(b, digits);
};

describe("sma", () => {
  it("averages the last N values, nothing before there are N", () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
    expect(sma([10, 20], 1)).toEqual([10, 20]);
  });
  it("is all warm-up when there's too little data", () => {
    expect(sma([1, 2], 3)).toEqual([null, null]);
    expect(sma([], 20)).toEqual([]);
  });
});

describe("ema", () => {
  it("seeds with the SMA, then k = 2 / (N + 1)", () => {
    // Seed (10 + 11 + 12) / 3 = 11; k = 0.5: 11 + 0.5 × (13 − 11) = 12; 12 + 0.5 × (20 − 12) = 16.
    expect(ema([10, 11, 12, 13, 20], 3)).toEqual([null, null, 11, 12, 16]);
  });
  it("lags a straight line by exactly (N − 1) / 2", () => {
    const out = ema(ramp(60), 21);
    expect(out.slice(0, 20).every((v) => v === null)).toBe(true);
    for (let i = 20; i < 60; i++) close(out[i]!, i + 1 - 10, 9);
  });
  it("skips leading gaps, so it can smooth another indicator", () => {
    expect(ema([null, null, 10, 11, 12, 13, 20], 3)).toEqual([null, null, null, null, 11, 12, 16]);
  });
  it("is all warm-up when there's too little data", () => {
    expect(ema([1, 2], 3)).toEqual([null, null]);
  });
});

describe("bollinger", () => {
  it("SMA ± 2 population standard deviations", () => {
    const b = bollinger(ramp(20), 20, 2);
    // 1…20: mean 10.5, population variance (20² − 1) / 12 = 33.25.
    const sd = Math.sqrt(33.25);
    expect(b.middle.slice(0, 19).every((v) => v === null)).toBe(true);
    expect(b.upper.slice(0, 19).every((v) => v === null)).toBe(true);
    expect(b.lower.slice(0, 19).every((v) => v === null)).toBe(true);
    close(b.middle[19]!, 10.5, 9);
    close(b.upper[19]!, 10.5 + 2 * sd, 9);
    close(b.lower[19]!, 10.5 - 2 * sd, 9);
  });
  it("collapses onto the average on a flat series", () => {
    const b = bollinger(new Array(25).fill(7), 20, 2);
    expect(b.upper[24]).toBe(7);
    expect(b.lower[24]).toBe(7);
  });
});

describe("rsi (Wilder)", () => {
  // Wilder's worked example as used by StockCharts (ChartSchool, "RSI"). Their
  // table rounds every step to 2 dp and shows 70.53, 66.32, 66.55…; worked
  // without rounding (as TA-Lib does) the same closes give the values below.
  const closes = [
    44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.0, 46.03, 46.41, 46.22, 45.64,
  ];
  it("matches the worked example, first value at index 14", () => {
    const out = rsi(closes, 14);
    expect(out.slice(0, 14).every((v) => v === null)).toBe(true);
    // First value by hand: plain means of the first 14 gains and losses.
    let g = 0;
    let l = 0;
    for (let i = 1; i <= 14; i++) {
      const d = closes[i]! - closes[i - 1]!;
      if (d > 0) g += d;
      else l -= d;
    }
    close(out[14]!, 100 - 100 / (1 + g / 14 / (l / 14)), 9);
    close(out[14]!, 70.4641, 4);
    close(out[15]!, 66.2496, 4);
    close(out[16]!, 66.4809, 4);
    close(out[17]!, 69.3469, 4);
    close(out[18]!, 66.2947, 4);
    close(out[19]!, 57.915, 4);
    // Within rounding of the published table.
    expect(Math.abs(out[14]! - 70.53)).toBeLessThan(0.1);
    expect(Math.abs(out[19]! - 57.97)).toBeLessThan(0.1);
  });
  it("is 100 with no losses, 50 when flat, 0 with no gains", () => {
    expect(rsi(ramp(20), 14)[19]).toBe(100);
    expect(rsi(new Array(20).fill(3), 14)[19]).toBe(50);
    expect(rsi(ramp(20).reverse(), 14)[19]).toBe(0);
  });
  it("needs period + 1 values", () => {
    expect(rsi(ramp(14), 14).every((v) => v === null)).toBe(true);
    expect(rsi(ramp(15), 14)[14]).toBe(100);
  });
});

describe("macd (12, 26, 9)", () => {
  it("warms up: MACD from index 25, signal and histogram from index 33", () => {
    const m = macd(ramp(50));
    expect(m.macd.findIndex((v) => v !== null)).toBe(25);
    expect(m.signal.findIndex((v) => v !== null)).toBe(33);
    expect(m.histogram.findIndex((v) => v !== null)).toBe(33);
  });
  it("on a straight line: MACD = 12.5 − 5.5 = 7, signal 7, histogram 0", () => {
    const m = macd(ramp(60));
    for (let i = 25; i < 60; i++) close(m.macd[i]!, 7, 9);
    for (let i = 33; i < 60; i++) {
      close(m.signal[i]!, 7, 9);
      close(m.histogram[i]!, 0, 9);
    }
  });
  it("matches EMA(12) − EMA(26) on uneven data", () => {
    const v = Array.from({ length: 40 }, (_, i) => 100 + 10 * Math.sin(i / 3) + i);
    const m = macd(v);
    const e12 = ema(v, 12);
    const e26 = ema(v, 26);
    for (let i = 25; i < 40; i++) close(m.macd[i]!, e12[i]! - e26[i]!, 12);
    expect(m.histogram[39]).toBeCloseTo(m.macd[39]! - m.signal[39]!, 12);
  });
  it("is all warm-up with too few candles", () => {
    const m = macd(ramp(20));
    expect([...m.macd, ...m.signal, ...m.histogram].every((v) => v === null)).toBe(true);
  });
});

describe("trend lines", () => {
  const times = [100, 200, 300, 400, 500];
  it("keeps a line inside the span, snapped to candle times", () => {
    expect(trendSegment({ time: 200, value: 10 }, { time: 400, value: 30 }, times)).toEqual([
      { time: 200, value: 10 },
      { time: 400, value: 30 },
    ]);
    // Either order of taps.
    expect(trendSegment({ time: 400, value: 30 }, { time: 200, value: 10 }, times)).toEqual([
      { time: 200, value: 10 },
      { time: 400, value: 30 },
    ]);
  });
  it("clips to the candles on screen and reads the value off the line", () => {
    // Drawn from t=0 (0) to t=1000 (100): slope 0.1 per second.
    expect(trendSegment({ time: 0, value: 0 }, { time: 1000, value: 100 }, times)).toEqual([
      { time: 100, value: 10 },
      { time: 500, value: 50 },
    ]);
  });
  it("hides a line that misses the span or is under one candle long", () => {
    expect(trendSegment({ time: 600, value: 1 }, { time: 900, value: 2 }, times)).toBeNull();
    expect(trendSegment({ time: 290, value: 1 }, { time: 310, value: 2 }, times)).toBeNull();
    expect(trendSegment({ time: 300, value: 1 }, { time: 300, value: 2 }, times)).toBeNull();
    expect(trendSegment({ time: 100, value: 1 }, { time: 500, value: 2 }, [100])).toBeNull();
  });
  it("nearest picks the closest time", () => {
    expect(nearest(times, 0)).toBe(100);
    expect(nearest(times, 249)).toBe(200);
    expect(nearest(times, 251)).toBe(300);
    expect(nearest(times, 9999)).toBe(500);
  });
});
