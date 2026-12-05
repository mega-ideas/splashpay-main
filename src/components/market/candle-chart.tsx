"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ArrowsInLineHorizontal, ArrowsOut } from "@phosphor-icons/react";
import type { IChartApi, ISeriesApi, MouseEventParams, Time, UTCTimestamp } from "lightweight-charts";
import { DAY_MS, candleChange, formatCandleTime, formatTick, toChartTime, volumeDivisor } from "@/lib/candles";
import { formatChartNumber, formatCompact, formatPct, trendOf, zoneFor, type Candle, type Vs } from "@/lib/market";
import { REDUCED_MOTION_QUERY, SHEET_SPRING } from "@/lib/motion";
import { cn } from "@/lib/cn";

// The coin chart: TradingView Lightweight Charts (Apache-2.0), loaded in the
// browser only. Candles (or a close line) with CoinGecko's 24h volume as a
// histogram underneath, a crosshair readout above, drag / pinch to pan and
// zoom, and a button that fits everything back in. Colours come from the
// theme tokens at runtime and follow the theme when it changes. The
// library's logo is off (no third-party logos); the text attribution its
// licence asks for sits under the chart (ChartAttribution).

export type ChartMode = "candles" | "line" | "area";

export const CHART_MODES: ReadonlyArray<{ mode: ChartMode; label: string }> = [
  { mode: "candles", label: "Candles" },
  { mode: "line", label: "Line" },
  { mode: "area", label: "Area" },
];

const HEIGHT = 240;

export interface Palette {
  up: string;
  down: string;
  upVol: string;
  downVol: string;
  text: string;
  ink: string;
  ground: string;
  grid: string;
  cross: string;
  label: string;
  hover: string;
  series: [string, string, string, string];
  font: string;
}

/** Theme tokens, read now (so a theme switch is picked up). */
export function readPalette(el: HTMLElement): Palette {
  const root = getComputedStyle(document.documentElement);
  const v = (name: string) => root.getPropertyValue(name).trim();
  return {
    up: v("--green-text"),
    down: v("--red-text"),
    upVol: v("--chip-green-bg"),
    downVol: v("--chip-red-bg"),
    text: v("--text-sub"),
    ink: v("--text"),
    ground: v("--bg-base"),
    grid: v("--line"),
    cross: v("--text-faint"),
    label: v("--btn-primary"),
    hover: v("--chip-neutral-bg"),
    series: [v("--series-1"), v("--series-2"), v("--series-3"), v("--series-4")],
    font: getComputedStyle(el).fontFamily,
  };
}

interface Series {
  candles: ISeriesApi<"Candlestick">;
  line: ISeriesApi<"Line">;
  area: ISeriesApi<"Area">;
  volume: ISeriesApi<"Histogram">;
}

export function CandleChart({
  candles,
  intervalMs,
  vs,
  label,
  mode,
  onMode,
  onExpand,
}: {
  candles: Candle[];
  intervalMs: number;
  vs: Vs;
  /** Accessible name, e.g. "Solana price, past 7 days". */
  label: string;
  /** Candles or a close line. Held by the screen so it survives a range or unit switch. */
  mode: ChartMode;
  onMode: (m: ChartMode) => void;
  /** Opens the full-screen chart. */
  onExpand?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const series = useRef<Series | null>(null);
  /** Chart time → candle index, for the crosshair. */
  const index = useRef(new Map<number, number>());
  /** Shown if the data can't be drawn (toggled from the effect, not via state). */
  const drawError = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState<number | null>(null);

  const last = candles.length - 1;
  const rangeTrend = trendOf(candles.length > 0 ? ((candles[last]!.c - candles[0]!.o) / candles[0]!.o) * 100 : null);

  // Create the chart once, in the browser only.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let gone = false;
    let observer: MutationObserver | null = null;
    let onMove: ((p: MouseEventParams<Time>) => void) | null = null;

    import("lightweight-charts")
      .then((lc) => {
        if (gone || !box.current) return;
        const p = readPalette(el);
        const reduce = window.matchMedia(REDUCED_MOTION_QUERY).matches;
        const c = lc.createChart(el, {
          autoSize: true,
          layout: {
            background: { type: lc.ColorType.Solid, color: "transparent" },
            textColor: p.text,
            fontFamily: p.font,
            fontSize: 11,
            // No third-party logos: the attribution is a text line under the chart.
            attributionLogo: false,
          },
          grid: { vertLines: { visible: false }, horzLines: { color: p.grid } },
          rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.08, bottom: 0.26 } },
          // Keep the same span in view when the box resizes (rotation, a wider window).
          timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true, secondsVisible: false, lockVisibleTimeRangeOnResize: true },
          crosshair: {
            mode: lc.CrosshairMode.Magnet,
            vertLine: { color: p.cross, labelBackgroundColor: p.label },
            horzLine: { color: p.cross, labelBackgroundColor: p.label },
          },
          // Drag sideways to pan, pinch to zoom; vertical drags still scroll the page.
          handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
          handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true, axisDoubleClickReset: true },
          kineticScroll: { touch: !reduce, mouse: false },
        });
        const s: Series = {
          candles: c.addSeries(lc.CandlestickSeries, {
            upColor: p.up,
            downColor: p.down,
            borderUpColor: p.up,
            borderDownColor: p.down,
            wickUpColor: p.up,
            wickDownColor: p.down,
            priceLineVisible: false,
          }),
          line: c.addSeries(lc.LineSeries, { color: p.up, lineWidth: 2, priceLineVisible: false, visible: false }),
          // Flat tint under the line: no gradient (Calm solid).
          area: c.addSeries(lc.AreaSeries, { lineColor: p.up, topColor: p.upVol, bottomColor: p.upVol, lineWidth: 2, priceLineVisible: false, visible: false }),
          volume: c.addSeries(lc.HistogramSeries, {
            priceScaleId: "volume",
            priceFormat: { type: "volume" },
            lastValueVisible: false,
            priceLineVisible: false,
          }),
        };
        c.priceScale("volume").applyOptions({ scaleMargins: { top: 0.8, bottom: 0 }, visible: false });

        onMove = (param) => {
          const t = typeof param.time === "number" ? param.time : null;
          setHover(t === null || param.point === undefined ? null : (index.current.get(t) ?? null));
        };
        c.subscribeCrosshairMove(onMove);

        // Follow the theme: next-themes sets data-theme on <html>.
        observer = new MutationObserver(() => {
          if (!chart.current) return;
          const q = readPalette(el);
          chart.current.applyOptions({
            layout: { textColor: q.text, fontFamily: q.font },
            grid: { horzLines: { color: q.grid } },
            crosshair: { vertLine: { color: q.cross, labelBackgroundColor: q.label }, horzLine: { color: q.cross, labelBackgroundColor: q.label } },
          });
          el.dispatchEvent(new Event("splash:recolour"));
        });
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });

        chart.current = c;
        series.current = s;
        setReady(true);
      })
      .catch(() => {
        if (!gone) setFailed(true);
      });

    return () => {
      gone = true;
      observer?.disconnect();
      if (chart.current && onMove) chart.current.unsubscribeCrosshairMove(onMove);
      chart.current?.remove();
      chart.current = null;
      series.current = null;
    };
  }, []);

  // Data, axis formats and colours that depend on the data (and the theme).
  useEffect(() => {
    const c = chart.current;
    const s = series.current;
    const el = box.current;
    if (!ready || !c || !s || !el) return;
    const intraday = intervalMs < DAY_MS;
    const off = zoneFor(vs).offsetSec;

    const paint = () => {
      const p = readPalette(el);
      const lineColour = rangeTrend === "down" ? p.down : p.up;
      s.candles.applyOptions({ upColor: p.up, downColor: p.down, borderUpColor: p.up, borderDownColor: p.down, wickUpColor: p.up, wickDownColor: p.down });
      s.line.applyOptions({ color: lineColour });
      const tint = rangeTrend === "down" ? p.downVol : p.upVol;
      s.area.applyOptions({ lineColor: lineColour, topColor: tint, bottomColor: tint });
      // Bars are relative heights; big rupiah volumes are scaled into the chart's safe range.
      const div = volumeDivisor(candles.map((k) => k.v));
      s.volume.setData(
        candles.map((k) =>
          k.v === null
            ? { time: toChartTime(k.t, off) as UTCTimestamp }
            : { time: toChartTime(k.t, off) as UTCTimestamp, value: k.v / div, color: k.c >= k.o ? p.upVol : p.downVol },
        ),
      );
    };

    c.applyOptions({
      localization: {
        locale: vs === "idr" ? "id-ID" : "en-MY",
        priceFormatter: (n: number) => formatChartNumber(n, vs),
        // Chart times are already wall-clock (toChartTime), so no offset here.
        timeFormatter: (t: Time) => (typeof t === "number" ? formatCandleTime(t * 1000, intervalMs, 0) : String(t)),
      },
      timeScale: {
        timeVisible: intraday,
        tickMarkFormatter: (t: Time, kind: number) => {
          if (typeof t !== "number") return null;
          // TickMarkType: 0 year, 1 month, 2 day of month, 3+ time.
          return formatTick(t, kind === 0 ? "year" : kind === 1 ? "month" : kind === 2 ? "day" : "time");
        },
      },
    });

    const map = new Map<number, number>();
    const ohlc = candles.map((k, i) => {
      const time = toChartTime(k.t, off);
      map.set(time, i);
      return { time: time as UTCTimestamp, open: k.o, high: k.h, low: k.l, close: k.c };
    });
    index.current = map;
    const note = drawError.current;
    try {
      s.candles.setData(ohlc);
      const closes = ohlc.map((k) => ({ time: k.time, value: k.close }));
      s.line.setData(closes);
      s.area.setData(closes);
      paint();
      c.timeScale().fitContent();
      if (note) note.hidden = true;
    } catch {
      // A value the chart can't draw: say so instead of taking the page down.
      if (note) note.hidden = false;
      return;
    }

    el.addEventListener("splash:recolour", paint);
    return () => el.removeEventListener("splash:recolour", paint);
  }, [ready, candles, intervalMs, vs, rangeTrend]);

  useEffect(() => {
    const s = series.current;
    if (!ready || !s) return;
    s.candles.applyOptions({ visible: mode === "candles" });
    s.line.applyOptions({ visible: mode === "line" });
    s.area.applyOptions({ visible: mode === "area" });
  }, [ready, mode]);

  const fit = () => chart.current?.timeScale().fitContent();

  return (
    <div className="flex flex-col gap-2">
      <CandleReadout candles={candles} hover={hover} intervalMs={intervalMs} vs={vs} />

      <div className="relative" style={{ height: HEIGHT }}>
        <div ref={box} role="img" aria-label={label} className="absolute inset-0" />
        <div
          ref={drawError}
          hidden
          className="absolute inset-0 grid place-items-center rounded-2xl px-4 text-center text-[14px] text-sub [&[hidden]]:hidden"
          style={{ background: "var(--surface-2)" }}
        >
          Couldn&apos;t draw this chart. Try another range.
        </div>
        {failed ? (
          <div className="absolute inset-0 grid place-items-center rounded-2xl px-4 text-center text-[14px] text-sub" style={{ background: "var(--surface-2)" }}>
            Couldn&apos;t start the chart. Reload the page to try again.
          </div>
        ) : !ready ? (
          <div className="absolute inset-0 animate-pulse rounded-2xl" style={{ background: "var(--chip-neutral-bg)" }} aria-label="Loading chart" />
        ) : null}
      </div>

      <div className="flex items-center gap-2">
        <ModeSwitch mode={mode} onMode={onMode} layoutId="market-mode-pill" />
        <span className="flex-1" />
        {onExpand ? (
          <button
            type="button"
            onClick={onExpand}
            aria-label="Expand chart"
            title="Full screen with indicators and drawing tools"
            className="press btn-secondary inline-flex min-h-11 min-w-11 items-center justify-center rounded-full"
          >
            <ArrowsOut size={18} aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={fit}
          disabled={!ready}
          className="press btn-secondary inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold disabled:opacity-50"
        >
          <ArrowsInLineHorizontal size={18} aria-hidden="true" />
          Fit
        </button>
      </div>
    </div>
  );
}

/** Candles / Line / Area. `layoutId` keeps each switch's sliding pill to itself. */
export function ModeSwitch({ mode, onMode, layoutId }: { mode: ChartMode; onMode: (m: ChartMode) => void; layoutId: string }) {
  return (
    <div role="radiogroup" aria-label="Chart type" className="flex rounded-full p-1" style={{ background: "var(--chip-neutral-bg)" }}>
      {CHART_MODES.map(({ mode: m, label }) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={mode === m}
          onClick={() => onMode(m)}
          className={cn("relative min-h-11 min-w-11 rounded-full px-3 text-[13px] font-semibold", mode === m ? "text-[var(--btn-primary-text)]" : "text-sub")}
        >
          {mode === m ? <motion.span layoutId={layoutId} className="btn-primary absolute inset-0 rounded-full" transition={SHEET_SPRING} /> : null}
          <span className="relative">{label}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * The O / H / L / C readout for the candle under the crosshair (the last
 * candle when there's none), with its change, time and 24h volume.
 */
export function CandleReadout({
  candles,
  hover,
  intervalMs,
  vs,
  wide = false,
}: {
  candles: Candle[];
  hover: number | null;
  intervalMs: number;
  vs: Vs;
  /** Four columns in landscape even for rupiah (the full-screen chart has the width). */
  wide?: boolean;
}) {
  const zone = zoneFor(vs);
  const last = candles.length - 1;
  const at = hover !== null && hover >= 0 && hover <= last ? hover : last;
  const shown = at >= 0 ? candles[at]! : null;
  const change = shown ? candleChange(shown, at > 0 ? candles[at - 1] : null) : null;
  const tone = (t: ReturnType<typeof trendOf>) => (t === "up" ? "text-green" : t === "down" ? "text-red" : "text-sub");
  return (
    <div className={cn("text-[12px]", vs === "idr" ? "min-h-[54px]" : "min-h-[36px]", wide && "landscape:min-h-[36px]")} data-testid="chart-readout">
      {shown ? (
        <>
          <dl className={cn("tabular grid gap-x-2 font-semibold", vs === "idr" ? "grid-cols-2" : "grid-cols-4", wide && "landscape:grid-cols-4")}>
            {(
              [
                ["O", shown.o],
                ["H", shown.h],
                ["L", shown.l],
                ["C", shown.c],
              ] as const
            ).map(([k, n]) => (
              <div key={k} className="flex min-w-0 gap-1">
                <dt className="text-sub">{k}</dt>
                <dd className="truncate">{formatChartNumber(n, vs)}</dd>
              </div>
            ))}
          </dl>
          <p className="tabular truncate text-sub">
            <span className={cn("font-semibold", tone(trendOf(change)))}>{formatPct(change, 2)}</span>
            {" · "}
            {formatCandleTime(shown.t, intervalMs, zone.offsetSec)}
            {intervalMs < DAY_MS ? ` ${zone.abbr}` : ""}
            {shown.v !== null ? ` · Vol 24h ${formatCompact(shown.v, vs)}` : ""}
          </p>
        </>
      ) : null}
    </div>
  );
}

/**
 * The attribution the chart library's licence asks for: the NOTICE text and
 * a link to tradingview.com (the on-chart logo is turned off).
 */
export function ChartAttribution() {
  return (
    <p className="text-[12px] text-faint">
      Chart: TradingView Lightweight Charts™, Copyright (c) 2025 TradingView, Inc.{" "}
      <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
        tradingview.com
      </a>
    </p>
  );
}
