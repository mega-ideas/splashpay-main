"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { Vs } from "@/lib/market";

// What the full-screen chart remembers on this phone (localStorage): which
// indicators are on, the crosshair and scale choices, and the lines drawn on
// each coin. Nothing here leaves the device.

const EVENT = "splash-chart-store";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage full or blocked: the choice still applies until the page closes.
  }
  window.dispatchEvent(new Event(EVENT));
}

function useStored(key: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
}

/* ------------------------------------------------------------ preferences */

export interface ChartPrefs {
  sma20: boolean;
  sma50: boolean;
  ema21: boolean;
  bb: boolean;
  volume: boolean;
  rsi: boolean;
  macd: boolean;
  /** Crosshair snaps to the close. */
  magnet: boolean;
  /** Logarithmic price scale. */
  log: boolean;
}

export const DEFAULT_PREFS: ChartPrefs = {
  sma20: false,
  sma50: false,
  ema21: false,
  bb: false,
  volume: true,
  rsi: false,
  macd: false,
  magnet: true,
  log: false,
};

const PREFS_KEY = "splash.chart.prefs.v1";

export function parsePrefs(raw: string | null): ChartPrefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object") return DEFAULT_PREFS;
    const o = v as Record<string, unknown>;
    const out = { ...DEFAULT_PREFS };
    for (const k of Object.keys(DEFAULT_PREFS) as Array<keyof ChartPrefs>) if (typeof o[k] === "boolean") out[k] = o[k];
    return out;
  } catch {
    return DEFAULT_PREFS;
  }
}

export function useChartPrefs(): [ChartPrefs, (patch: Partial<ChartPrefs>) => void] {
  const raw = useStored(PREFS_KEY);
  const prefs = useMemo(() => parsePrefs(raw), [raw]);
  const set = useCallback((patch: Partial<ChartPrefs>) => write(PREFS_KEY, JSON.stringify({ ...parsePrefs(read(PREFS_KEY)), ...patch })), []);
  return [prefs, set];
}

/* --------------------------------------------------------------- drawings */

/** A point on the chart: real time (ms since epoch, UTC) and a price in the unit it was drawn in. */
export interface DrawPoint {
  t: number;
  p: number;
}

export type Drawing = { id: string; kind: "hline"; price: number } | { id: string; kind: "trend"; a: DrawPoint; b: DrawPoint };

const MAX_DRAWINGS = 40;

/** Per coin and unit: a line at RM 300 means nothing in rupiah. */
const drawingsKey = (coin: string, vs: Vs) => `splash.chart.drawings.v1:${coin}:${vs}`;

const fin = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const point = (v: unknown): v is DrawPoint => !!v && typeof v === "object" && fin((v as DrawPoint).t) && fin((v as DrawPoint).p) && (v as DrawPoint).p > 0;

export function parseDrawings(raw: string | null): Drawing[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    const out: Drawing[] = [];
    for (const d of v) {
      if (!d || typeof d !== "object" || typeof d.id !== "string") continue;
      if (d.kind === "hline" && fin(d.price) && d.price > 0) out.push({ id: d.id, kind: "hline", price: d.price });
      else if (d.kind === "trend" && point(d.a) && point(d.b)) out.push({ id: d.id, kind: "trend", a: { t: d.a.t, p: d.a.p }, b: { t: d.b.t, p: d.b.p } });
    }
    return out.slice(-MAX_DRAWINGS);
  } catch {
    return [];
  }
}

export function useDrawings(coin: string, vs: Vs): [Drawing[], (next: Drawing[]) => void] {
  const key = drawingsKey(coin, vs);
  const raw = useStored(key);
  const drawings = useMemo(() => parseDrawings(raw), [raw]);
  const set = useCallback((next: Drawing[]) => write(key, next.length > 0 ? JSON.stringify(next.slice(-MAX_DRAWINGS)) : null), [key]);
  return [drawings, set];
}

export function newDrawingId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
