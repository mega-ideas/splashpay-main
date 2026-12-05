"use client";

import { useEffect, useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import { createPortal } from "react-dom";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { ArrowsInLineHorizontal, ChartLine, LineSegment, Minus, PencilSimpleLine, Trash, X } from "@phosphor-icons/react";
import type { IChartApi, IPriceLine, ISeriesApi, MouseEventParams, SeriesType, Time, UTCTimestamp, WhitespaceData, LineData } from "lightweight-charts";
import { Sheet } from "@/components/glass/sheet";
import { CandleReadout, ChartAttribution, ModeSwitch, readPalette, type ChartMode } from "@/components/market/candle-chart";
import { newDrawingId, useChartPrefs, useDrawings, type ChartPrefs, type DrawPoint, type Drawing } from "@/components/market/chart-store";
import { PriceSource } from "@/components/market/price-source";
import { UnitToggle } from "@/components/market/unit-toggle";
import { DAY_MS, formatCandleTime, formatTick, toChartTime, volumeDivisor } from "@/lib/candles";
import { bollinger, ema, macd, rsi, sma, trendSegment, type Series as Values } from "@/lib/indicators";
import { RANGES, RANGE_INFO, formatChartNumber, formatCompact, formatPrice, zoneFor, type Candle, type Range, type Vs } from "@/lib/market";
import { REDUCED_MOTION_QUERY, SHEET_SPRING } from "@/lib/motion";
import { cn } from "@/lib/cn";

// The full-screen coin chart: the same TradingView Lightweight Charts
// library as the inline chart, on CoinGecko candles, with indicators worked
// out on the phone (lib/indicators), separate panes for volume, RSI and
// MACD, and simple drawings (horizontal and trend lines) kept per coin on
// this device. No TradingView widget or logo: the licence's text
// attribution stays on screen.

type Lib = typeof import("lightweight-charts");
type Tool = "none" | "hline" | "trend";

export interface FullChartProps {
  coin: string;
  name: string;
  price: number | null;
  vs: Vs;
  onVs: (v: Vs) => void;
  range: Range;
  onRange: (r: Range) => void;
  /** Null while this range and unit load. */
  candles: Candle[] | null;
  intervalMs: number;
  error: string | null;
  stale: boolean;
  asOf: string | null;
  mode: ChartMode;
  onMode: (m: ChartMode) => void;
  onClose: () => void;
}

export function ChartFullScreen(props: FullChartProps) {
  const { coin, name, price, vs, onVs, range, onRange, candles, intervalMs, error, stale, asOf, mode, onMode, onClose } = props;
  const titleId = useId();
  const reduce = useReducedMotion();
  const engine = useRef<EngineApi>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [prefs, setPrefs] = useChartPrefs();
  const [drawings, setDrawings] = useDrawings(coin, vs);
  const [panel, setPanel] = useState<"none" | "indicators" | "draw">("none");
  const [tool, setTool] = useState<Tool>("none");
  const [pending, setPending] = useState<DrawPoint | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [ready, setReady] = useState(false);

  // Lock the page behind, move focus in, and put it back on close.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      before?.focus?.();
    };
  }, []);

  // Escape: cancels a drawing first, then closes. An open sheet handles its own Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || panel !== "none") return;
      if (tool !== "none") {
        setTool("none");
        setPending(null);
      } else onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [panel, tool, onClose]);

  const startTool = (t: Tool) => {
    setPanel("none");
    setPending(null);
    setTool(t);
  };
  const cancelTool = () => {
    setTool("none");
    setPending(null);
  };
  const onTap = (p: DrawPoint) => {
    if (tool === "hline") {
      setDrawings([...drawings, { id: newDrawingId(), kind: "hline", price: p.p }]);
      setTool("none");
    } else if (tool === "trend") {
      if (!pending) setPending(p);
      else if (pending.t !== p.t) {
        setDrawings([...drawings, { id: newDrawingId(), kind: "trend", a: pending, b: p }]);
        setPending(null);
        setTool("none");
      }
    }
  };

  const hint =
    tool === "hline" ? "Tap the chart to place a line at that price." : tool === "trend" ? (pending ? "Now tap the second point." : "Tap the first point of the trend line.") : null;
  const loading = candles === null && !error;
  const shownCandles = candles ?? [];

  return createPortal(
    <LayoutGroup id="chart-full">
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="chart-full"
        className="fixed inset-0 z-[70] flex flex-col gap-2 overflow-hidden px-3 pb-[calc(8px+env(safe-area-inset-bottom))] pt-[calc(8px+env(safe-area-inset-top))] landscape:gap-1"
        style={{ background: "var(--bg-base)", color: "var(--text)", overscrollBehavior: "contain" }}
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: 0.16 } }}
      >
        {/* In landscape the readout moves up into the header row, leaving the height to the chart. */}
        <header className="flex flex-wrap items-center gap-2 landscape:flex-nowrap">
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            aria-label="Close full-screen chart"
            className="glass press grid h-11 w-11 shrink-0 place-items-center"
            style={{ borderRadius: 999 }}
          >
            <X size={20} aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1 landscape:max-w-[30%] landscape:flex-none">
            <h2 id={titleId} className="truncate text-[15px] font-bold leading-tight">
              {name}
            </h2>
            <p className="amount tabular truncate text-[20px]">{formatPrice(price, vs)}</p>
          </div>
          <UnitToggle value={vs} onChange={onVs} />
          <div className="order-last basis-full landscape:order-none landscape:min-w-0 landscape:flex-1 landscape:basis-auto">
            <CandleReadout candles={shownCandles} hover={hover} intervalMs={intervalMs} vs={vs} wide />
          </div>
        </header>

        {stale && asOf ? <PriceSource asOf={asOf} stale /> : null}

        <div className="relative min-h-0 flex-1">
          <Engine
            ref={engine}
            candles={shownCandles}
            intervalMs={intervalMs}
            vs={vs}
            range={range}
            mode={mode}
            prefs={prefs}
            drawings={drawings}
            label={`${name} price, ${RANGE_INFO[range].words}, full screen`}
            onHover={setHover}
            onTap={onTap}
            onReady={setReady}
          />
          {hint ? (
            <div className="absolute inset-x-2 top-2 flex items-center gap-2 rounded-2xl border px-3 py-1.5" style={{ background: "var(--surface)", borderColor: "var(--border)" }}>
              <p role="status" className="flex-1 text-[13px] font-semibold">
                {hint}
              </p>
              <button type="button" onClick={cancelTool} className="press min-h-11 rounded-full px-3 text-[13px] font-semibold text-sub">
                Cancel
              </button>
            </div>
          ) : null}
          {error && !candles ? (
            <div className="absolute inset-0 grid place-items-center rounded-2xl px-4 text-center text-[14px] text-sub" style={{ background: "var(--surface-2)" }}>
              {`Couldn't load the chart. ${error}`}
            </div>
          ) : loading ? (
            <div className="absolute inset-0 animate-pulse rounded-2xl" style={{ background: "var(--chip-neutral-bg)" }} aria-label="Loading chart" />
          ) : candles && candles.length === 0 ? (
            <div className="absolute inset-0 grid place-items-center rounded-2xl px-4 text-center text-[14px] text-sub" style={{ background: "var(--surface-2)" }}>
              No chart from CoinGecko right now.
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-2 landscape:flex-row landscape:items-center">
          <div role="radiogroup" aria-label="Time range" className="flex rounded-full p-1 landscape:flex-1" style={{ background: "var(--chip-neutral-bg)" }}>
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={range === r}
                onClick={() => onRange(r)}
                className={cn("relative min-h-11 min-w-11 flex-1 rounded-full text-[13px] font-semibold", range === r ? "text-[var(--btn-primary-text)]" : "text-sub")}
              >
                {range === r ? <motion.span layoutId="range-pill" className="btn-primary absolute inset-0 rounded-full" transition={SHEET_SPRING} /> : null}
                <span className="relative">{RANGE_INFO[r].label}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <ModeSwitch mode={mode} onMode={onMode} layoutId="mode-pill" />
            <span className="flex-1" />
            <ToolButton label="Indicators" onClick={() => setPanel("indicators")}>
              <ChartLine size={18} aria-hidden="true" />
            </ToolButton>
            <ToolButton label="Draw" onClick={() => setPanel("draw")} active={tool !== "none"}>
              <PencilSimpleLine size={18} aria-hidden="true" />
            </ToolButton>
            <ToolButton label="Fit" onClick={() => engine.current?.fit()} disabled={!ready}>
              <ArrowsInLineHorizontal size={18} aria-hidden="true" />
            </ToolButton>
          </div>
        </div>

        <ChartAttribution />

        <Sheet open={panel === "indicators"} onClose={() => setPanel("none")} title="Indicators">
          <IndicatorPanel prefs={prefs} onChange={setPrefs} />
        </Sheet>
        <Sheet open={panel === "draw"} onClose={() => setPanel("none")} title="Draw">
          <DrawPanel vs={vs} drawings={drawings} onTool={startTool} onChange={setDrawings} />
        </Sheet>
      </motion.div>
    </LayoutGroup>,
    document.body,
  );
}

function ToolButton({
  label,
  onClick,
  disabled,
  active,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={active === undefined ? undefined : active}
      className={cn(
        "press inline-flex min-h-11 min-w-11 items-center justify-center rounded-full disabled:opacity-50",
        active ? "btn-primary" : "btn-secondary",
      )}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ panels */

const OVERLAYS: ReadonlyArray<{ key: keyof ChartPrefs; label: string; tone: number }> = [
  { key: "sma20", label: "SMA 20", tone: 1 },
  { key: "sma50", label: "SMA 50", tone: 2 },
  { key: "ema21", label: "EMA 21", tone: 3 },
  { key: "bb", label: "Bollinger Bands (20, 2)", tone: 4 },
];

const PANES: ReadonlyArray<{ key: keyof ChartPrefs; label: string; note: string }> = [
  { key: "volume", label: "Volume", note: "CoinGecko's 24h volume" },
  { key: "rsi", label: "RSI 14", note: "Guide lines at 30 and 70" },
  { key: "macd", label: "MACD (12, 26, 9)", note: "With signal line and histogram" },
];

function IndicatorPanel({ prefs, onChange }: { prefs: ChartPrefs; onChange: (p: Partial<ChartPrefs>) => void }) {
  return (
    <div className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto pb-1">
      <p className="text-[17px] font-bold">Indicators</p>
      <Group title="On the price">
        {OVERLAYS.map((o) => (
          <Toggle key={o.key} label={o.label} on={prefs[o.key]} onChange={(v) => onChange({ [o.key]: v })} swatch={`var(--series-${o.tone})`} />
        ))}
      </Group>
      <Group title="Under the price">
        {PANES.map((o) => (
          <Toggle key={o.key} label={o.label} note={o.note} on={prefs[o.key]} onChange={(v) => onChange({ [o.key]: v })} />
        ))}
      </Group>
      <Group title="Crosshair and scale">
        <Toggle label="Magnet to close" note="The crosshair snaps to each close" on={prefs.magnet} onChange={(v) => onChange({ magnet: v })} />
        <Toggle label="Log scale" note="Equal steps for equal % moves" on={prefs.log} onChange={(v) => onChange({ log: v })} />
      </Group>
      <p className="text-[12px] text-faint">Worked out on your phone from CoinGecko candles. For information only, not advice.</p>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col">
      <h3 className="pb-1 text-[13px] font-semibold text-sub">{title}</h3>
      <div className="flex flex-col divide-y rounded-2xl border" style={{ borderColor: "var(--border)", background: "var(--surface-2)" }}>
        {children}
      </div>
    </section>
  );
}

function Toggle({ label, note, on, onChange, swatch }: { label: string; note?: string; on: boolean; onChange: (v: boolean) => void; swatch?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex min-h-12 items-center gap-3 px-3.5 py-2 text-left"
      style={{ borderColor: "var(--line)" }}
    >
      {swatch ? <span className="h-1 w-5 shrink-0 rounded-full" style={{ background: swatch }} aria-hidden="true" /> : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[15px] font-semibold">{label}</span>
        {note ? <span className="text-[12px] text-sub">{note}</span> : null}
      </span>
      <span
        aria-hidden="true"
        className="relative h-7 w-12 shrink-0 rounded-full transition-colors"
        style={{ background: on ? "var(--btn-primary)" : "var(--chip-neutral-bg)", border: "1px solid var(--border)" }}
      >
        <span
          className="absolute top-[3px] h-5 w-5 rounded-full transition-[left]"
          style={{ left: on ? 24 : 3, background: on ? "var(--btn-primary-text)" : "var(--surface)", boxShadow: "var(--shadow)" }}
        />
      </span>
    </button>
  );
}

function DrawPanel({ vs, drawings, onTool, onChange }: { vs: Vs; drawings: Drawing[]; onTool: (t: Tool) => void; onChange: (d: Drawing[]) => void }) {
  const zone = zoneFor(vs);
  const describe = (d: Drawing) =>
    d.kind === "hline"
      ? `Line at ${formatPrice(d.price, vs)}`
      : `Trend line ${formatCandleTime(Math.min(d.a.t, d.b.t), DAY_MS, zone.offsetSec)} to ${formatCandleTime(Math.max(d.a.t, d.b.t), DAY_MS, zone.offsetSec)}`;
  return (
    <div className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto pb-1">
      <p className="text-[17px] font-bold">Draw</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onTool("hline")} className="press btn-secondary flex min-h-12 items-center justify-center gap-2 rounded-2xl px-3 text-[14px] font-semibold">
          <Minus size={20} aria-hidden="true" />
          Horizontal line
        </button>
        <button type="button" onClick={() => onTool("trend")} className="press btn-secondary flex min-h-12 items-center justify-center gap-2 rounded-2xl px-3 text-[14px] font-semibold">
          <LineSegment size={20} aria-hidden="true" />
          Trend line
        </button>
      </div>
      {drawings.length > 0 ? (
        <section className="flex flex-col">
          <h3 className="pb-1 text-[13px] font-semibold text-sub">On this chart ({VS_WORD[vs]})</h3>
          <ul className="flex flex-col divide-y rounded-2xl border" style={{ borderColor: "var(--border)", background: "var(--surface-2)" }}>
            {drawings.map((d) => (
              <li key={d.id} className="flex min-h-12 items-center gap-2 pl-3.5 pr-1" style={{ borderColor: "var(--line)" }}>
                <span className="tabular min-w-0 flex-1 truncate text-[14px]">{describe(d)}</span>
                <button
                  type="button"
                  onClick={() => onChange(drawings.filter((x) => x.id !== d.id))}
                  aria-label={`Remove ${describe(d)}`}
                  className="press grid h-11 w-11 place-items-center rounded-full text-sub"
                >
                  <Trash size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="text-[14px] text-sub">Lines you draw stay on this coin, on this phone.</p>
      )}
      <button
        type="button"
        onClick={() => onChange([])}
        disabled={drawings.length === 0}
        className="press btn-secondary min-h-12 rounded-full text-[15px] font-semibold disabled:opacity-50"
      >
        Clear drawings
      </button>
    </div>
  );
}

const VS_WORD: Record<Vs, string> = { myr: "RM", usd: "US$", idr: "Rp" };

/* ------------------------------------------------------------------ engine */

interface EngineApi {
  fit: () => void;
}

interface Main {
  candles: ISeriesApi<"Candlestick">;
  line: ISeriesApi<"Line">;
  area: ISeriesApi<"Area">;
}

interface Overlays {
  sma20: ISeriesApi<"Line">;
  sma50: ISeriesApi<"Line">;
  ema21: ISeriesApi<"Line">;
  bbUpper: ISeriesApi<"Line">;
  bbMiddle: ISeriesApi<"Line">;
  bbLower: ISeriesApi<"Line">;
}

type Point = LineData<UTCTimestamp> | WhitespaceData<UTCTimestamp>;

/** Indicator values as line data, with gaps (whitespace) through the warm-up. */
function points(times: readonly number[], values: Values): Point[] {
  return times.map((t, i) => {
    const v = values[i];
    return v === null || v === undefined ? { time: t as UTCTimestamp } : { time: t as UTCTimestamp, value: v };
  });
}

/** "483.38B": the volume axis without the currency, to keep the price axis narrow. */
function shortVolume(n: number, vs: Vs): string {
  return formatCompact(n, vs).replace(/^(RM|US\$|Rp)\s?/, "");
}

const quiet = { priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false } as const;

function Engine({
  ref,
  candles,
  intervalMs,
  vs,
  range,
  mode,
  prefs,
  drawings,
  label,
  onHover,
  onTap,
  onReady,
}: {
  ref: Ref<EngineApi>;
  candles: Candle[];
  intervalMs: number;
  vs: Vs;
  range: Range;
  mode: ChartMode;
  prefs: ChartPrefs;
  drawings: Drawing[];
  label: string;
  onHover: (i: number | null) => void;
  onTap: (p: DrawPoint) => void;
  onReady: (ready: boolean) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const lib = useRef<Lib | null>(null);
  const chart = useRef<IChartApi | null>(null);
  const main = useRef<Main | null>(null);
  const overlays = useRef<Overlays | null>(null);
  const paneSeries = useRef<Array<ISeriesApi<SeriesType>>>([]);
  const drawn = useRef<{ lines: Array<{ series: ISeriesApi<SeriesType>; line: IPriceLine }>; trends: Array<ISeriesApi<"Line">> }>({ lines: [], trends: [] });
  /** The latest candles and callbacks, for the chart's own event handlers. */
  const latest = useRef({ candles, onHover, onTap, mode });
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Bumped when the theme changes, so colours are read again. */
  const [theme, setTheme] = useState(0);

  useEffect(() => {
    latest.current = { candles, onHover, onTap, mode };
  });

  useImperativeHandle(ref, () => ({
    fit: () => {
      const c = chart.current;
      if (!c) return;
      c.timeScale().fitContent();
      for (const p of c.panes()) {
        for (const s of p.getSeries()) s.priceScale().applyOptions({ autoScale: true });
      }
    },
  }));

  const activeSeries = (m: Main, md: ChartMode): ISeriesApi<SeriesType> => (md === "candles" ? m.candles : md === "line" ? m.line : m.area);

  // Create the chart once.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let gone = false;
    let observer: MutationObserver | null = null;
    let onMove: ((p: MouseEventParams<Time>) => void) | null = null;
    let onClick: ((p: MouseEventParams<Time>) => void) | null = null;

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
            attributionLogo: false,
            panes: { separatorColor: p.grid, separatorHoverColor: p.hover, enableResize: true },
          },
          grid: { vertLines: { visible: false }, horzLines: { color: p.grid } },
          rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.08, bottom: 0.08 } },
          timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true, secondsVisible: false, lockVisibleTimeRangeOnResize: true },
          crosshair: {
            mode: lc.CrosshairMode.Magnet,
            vertLine: { color: p.cross, labelBackgroundColor: p.label },
            horzLine: { color: p.cross, labelBackgroundColor: p.label },
          },
          // Nothing scrolls behind the full screen, so every drag belongs to the chart.
          handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true },
          handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true, axisDoubleClickReset: true },
          kineticScroll: { touch: !reduce, mouse: false },
        });
        const line = (color: string, extra: object = {}) => c.addSeries(lc.LineSeries, { color, lineWidth: 1, visible: false, ...quiet, ...extra });
        main.current = {
          candles: c.addSeries(lc.CandlestickSeries, { priceLineVisible: false }),
          line: c.addSeries(lc.LineSeries, { lineWidth: 2, priceLineVisible: false, visible: false }),
          area: c.addSeries(lc.AreaSeries, { lineWidth: 2, priceLineVisible: false, visible: false }),
        };
        overlays.current = {
          sma20: line(p.series[0]),
          sma50: line(p.series[1]),
          ema21: line(p.series[2]),
          bbUpper: line(p.series[3]),
          bbMiddle: line(p.series[3], { lineStyle: lc.LineStyle.Dashed }),
          bbLower: line(p.series[3]),
        };

        onMove = (param) => {
          const i = param.logical;
          const n = latest.current.candles.length;
          latest.current.onHover(param.point === undefined || i === undefined || n === 0 ? null : Math.max(0, Math.min(n - 1, Math.round(i))));
        };
        onClick = (param) => {
          const m = main.current;
          const list = latest.current.candles;
          if (!m || !param.point || param.logical === undefined || list.length === 0 || (param.paneIndex ?? 0) !== 0) return;
          const price = activeSeries(m, latest.current.mode).coordinateToPrice(param.point.y);
          if (price === null || !Number.isFinite(price) || price <= 0) return;
          const i = Math.max(0, Math.min(list.length - 1, Math.round(param.logical)));
          latest.current.onTap({ t: list[i]!.t, p: price });
        };
        c.subscribeCrosshairMove(onMove);
        c.subscribeClick(onClick);

        observer = new MutationObserver(() => setTheme((t) => t + 1));
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });

        lib.current = lc;
        chart.current = c;
        setReady(true);
      })
      .catch(() => {
        if (!gone) setFailed(true);
      });

    return () => {
      gone = true;
      observer?.disconnect();
      if (chart.current) {
        if (onMove) chart.current.unsubscribeCrosshairMove(onMove);
        if (onClick) chart.current.unsubscribeClick(onClick);
        chart.current.remove();
      }
      chart.current = null;
      main.current = null;
      overlays.current = null;
      paneSeries.current = [];
      drawn.current = { lines: [], trends: [] };
    };
  }, []);

  useEffect(() => onReady(ready), [ready, onReady]);

  const off = zoneFor(vs).offsetSec;

  // Price data, overlays, axis formats and colours.
  useEffect(() => {
    const c = chart.current;
    const m = main.current;
    const o = overlays.current;
    const el = box.current;
    if (!ready || !c || !m || !o || !el) return;
    const p = readPalette(el);
    c.applyOptions({
      layout: { textColor: p.text, fontFamily: p.font, panes: { separatorColor: p.grid, separatorHoverColor: p.hover } },
      grid: { horzLines: { color: p.grid } },
      crosshair: { vertLine: { color: p.cross, labelBackgroundColor: p.label }, horzLine: { color: p.cross, labelBackgroundColor: p.label } },
      // Prices are formatted per series (priceFormat below), so the volume,
      // RSI and MACD panes keep their own number styles.
      localization: {
        locale: vs === "idr" ? "id-ID" : "en-MY",
        timeFormatter: (t: Time) => (typeof t === "number" ? formatCandleTime(t * 1000, intervalMs, 0) : String(t)),
      },
      timeScale: {
        timeVisible: intervalMs < DAY_MS,
        tickMarkFormatter: (t: Time, kind: number) => {
          if (typeof t !== "number") return null;
          return formatTick(t, kind === 0 ? "year" : kind === 1 ? "month" : kind === 2 ? "day" : "time");
        },
      },
    });
    const priceFormat = { type: "custom" as const, minMove: 1e-9, formatter: (n: number) => formatChartNumber(n, vs) };
    for (const s of [m.candles, m.line, m.area, o.sma20, o.sma50, o.ema21, o.bbUpper, o.bbMiddle, o.bbLower]) s.applyOptions({ priceFormat });
    const trend = candles.length > 0 && candles[candles.length - 1]!.c < candles[0]!.o ? "down" : "up";
    const lineColour = trend === "down" ? p.down : p.up;
    const tint = trend === "down" ? p.downVol : p.upVol;
    m.candles.applyOptions({ upColor: p.up, downColor: p.down, borderUpColor: p.up, borderDownColor: p.down, wickUpColor: p.up, wickDownColor: p.down });
    m.line.applyOptions({ color: lineColour });
    m.area.applyOptions({ lineColor: lineColour, topColor: tint, bottomColor: tint });
    o.sma20.applyOptions({ color: p.series[0] });
    o.sma50.applyOptions({ color: p.series[1] });
    o.ema21.applyOptions({ color: p.series[2] });
    for (const s of [o.bbUpper, o.bbMiddle, o.bbLower]) s.applyOptions({ color: p.series[3] });
    if (candles.length === 0) return;

    const times = candles.map((k) => toChartTime(k.t, off));
    const closes = candles.map((k) => k.c);
    try {
      m.candles.setData(candles.map((k, i) => ({ time: times[i] as UTCTimestamp, open: k.o, high: k.h, low: k.l, close: k.c })));
      const closeLine = closes.map((v, i) => ({ time: times[i] as UTCTimestamp, value: v }));
      m.line.setData(closeLine);
      m.area.setData(closeLine);
      o.sma20.setData(points(times, sma(closes, 20)));
      o.sma50.setData(points(times, sma(closes, 50)));
      o.ema21.setData(points(times, ema(closes, 21)));
      const bb = bollinger(closes, 20, 2);
      o.bbUpper.setData(points(times, bb.upper));
      o.bbMiddle.setData(points(times, bb.middle));
      o.bbLower.setData(points(times, bb.lower));
    } catch {
      // A value the chart can't draw: leave the last good picture.
    }
  }, [ready, candles, intervalMs, vs, off, theme]);

  // Fit when the range or unit changes (not on each refresh, which would undo a zoom).
  const hasData = candles.length > 0;
  useEffect(() => {
    if (ready && hasData) chart.current?.timeScale().fitContent();
  }, [ready, range, vs, hasData]);

  useEffect(() => {
    const m = main.current;
    if (!ready || !m) return;
    m.candles.applyOptions({ visible: mode === "candles" });
    m.line.applyOptions({ visible: mode === "line" });
    m.area.applyOptions({ visible: mode === "area" });
  }, [ready, mode]);

  useEffect(() => {
    const o = overlays.current;
    if (!ready || !o) return;
    o.sma20.applyOptions({ visible: prefs.sma20 });
    o.sma50.applyOptions({ visible: prefs.sma50 });
    o.ema21.applyOptions({ visible: prefs.ema21 });
    for (const s of [o.bbUpper, o.bbMiddle, o.bbLower]) s.applyOptions({ visible: prefs.bb });
  }, [ready, prefs.sma20, prefs.sma50, prefs.ema21, prefs.bb]);

  useEffect(() => {
    const c = chart.current;
    const lc = lib.current;
    if (!ready || !c || !lc) return;
    c.applyOptions({ crosshair: { mode: prefs.magnet ? lc.CrosshairMode.Magnet : lc.CrosshairMode.Normal } });
    c.priceScale("right", 0).applyOptions({ mode: prefs.log ? lc.PriceScaleMode.Logarithmic : lc.PriceScaleMode.Normal });
  }, [ready, prefs.magnet, prefs.log]);

  // Panes under the price: rebuilt when one is switched on or off, or the data changes.
  useEffect(() => {
    const c = chart.current;
    const lc = lib.current;
    const el = box.current;
    if (!ready || !c || !lc || !el) return;
    for (const s of paneSeries.current) c.removeSeries(s);
    paneSeries.current = [];
    if (candles.length === 0) return;
    const p = readPalette(el);
    const times = candles.map((k) => toChartTime(k.t, off));
    const closes = candles.map((k) => k.c);
    const added: Array<ISeriesApi<SeriesType>> = [];
    let pane = 0;
    const small = { type: "custom" as const, minMove: 1e-9, formatter: (n: number) => formatChartNumber(n, vs) };

    try {
      if (prefs.volume) {
        pane += 1;
        const div = volumeDivisor(candles.map((k) => k.v));
        const vol = c.addSeries(
          lc.HistogramSeries,
          { ...quiet, priceFormat: { type: "custom", minMove: 1, formatter: (n: number) => shortVolume(n * div, vs) } },
          pane,
        );
        vol.setData(
          candles.map((k, i) =>
            k.v === null
              ? { time: times[i] as UTCTimestamp }
              : { time: times[i] as UTCTimestamp, value: k.v / div, color: k.c >= k.o ? p.upVol : p.downVol },
          ),
        );
        added.push(vol);
      }
      if (prefs.rsi) {
        pane += 1;
        const r = c.addSeries(
          lc.LineSeries,
          {
            color: p.series[1],
            lineWidth: 1,
            priceLineVisible: false,
            crosshairMarkerVisible: false,
            priceFormat: { type: "price", precision: 1, minMove: 0.1 },
            autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }),
          },
          pane,
        );
        r.setData(points(times, rsi(closes, 14)));
        for (const level of [30, 70]) {
          r.createPriceLine({ price: level, color: p.cross, lineWidth: 1, lineStyle: lc.LineStyle.Dashed, axisLabelVisible: true, title: "" });
        }
        added.push(r);
      }
      if (prefs.macd) {
        pane += 1;
        const m = macd(closes, 12, 26, 9);
        const hist = c.addSeries(lc.HistogramSeries, { ...quiet, priceFormat: small }, pane);
        hist.setData(
          times.map((t, i) => {
            const v = m.histogram[i];
            return v === null || v === undefined ? { time: t as UTCTimestamp } : { time: t as UTCTimestamp, value: v, color: v >= 0 ? p.up : p.down };
          }),
        );
        const ml = c.addSeries(lc.LineSeries, { color: p.series[0], lineWidth: 1, priceLineVisible: false, crosshairMarkerVisible: false, priceFormat: small }, pane);
        ml.setData(points(times, m.macd));
        const sig = c.addSeries(lc.LineSeries, { color: p.series[2], lineWidth: 1, ...quiet, priceFormat: small }, pane);
        sig.setData(points(times, m.signal));
        added.push(hist, ml, sig);
      }
    } catch {
      // Leave what was added; the price pane still works.
    }
    paneSeries.current = added;
    const panes = c.panes();
    panes[0]?.setStretchFactor(panes.length > 1 ? Math.max(2, panes.length - 1) : 1);
    for (const extra of panes.slice(1)) extra.setStretchFactor(1);
    // How many panes are showing, for tests and for anyone inspecting the page.
    el.dataset.panes = String(panes.length);
  }, [ready, candles, vs, off, prefs.volume, prefs.rsi, prefs.macd, theme]);

  // Drawings: horizontal lines as price lines on the series in view, trend lines as two-point line series.
  useEffect(() => {
    const c = chart.current;
    const lc = lib.current;
    const m = main.current;
    const el = box.current;
    if (!ready || !c || !lc || !m || !el) return;
    for (const { series, line } of drawn.current.lines) series.removePriceLine(line);
    for (const s of drawn.current.trends) c.removeSeries(s);
    drawn.current = { lines: [], trends: [] };
    if (candles.length === 0) return;
    const p = readPalette(el);
    const target = activeSeries(m, mode);
    const times = candles.map((k) => toChartTime(k.t, off));
    for (const d of drawings) {
      if (d.kind === "hline") {
        const line = target.createPriceLine({
          price: d.price,
          color: p.ink,
          lineWidth: 1,
          lineStyle: lc.LineStyle.Dashed,
          axisLabelVisible: true,
          axisLabelColor: p.ink,
          axisLabelTextColor: p.ground,
          title: "",
        });
        drawn.current.lines.push({ series: target, line });
      } else {
        const seg = trendSegment({ time: toChartTime(d.a.t, off), value: d.a.p }, { time: toChartTime(d.b.t, off), value: d.b.p }, times);
        if (!seg) continue;
        const s = c.addSeries(lc.LineSeries, {
          color: p.ink,
          lineWidth: 2,
          ...quiet,
          pointMarkersVisible: true,
          pointMarkersRadius: 3,
          autoscaleInfoProvider: () => null,
          priceFormat: { type: "custom", minMove: 1e-9, formatter: (n: number) => formatChartNumber(n, vs) },
        });
        s.setData(seg.map((q) => ({ time: q.time as UTCTimestamp, value: q.value })));
        drawn.current.trends.push(s);
      }
    }
  }, [ready, candles, drawings, mode, vs, off, theme]);

  return (
    <>
      <div ref={box} role="img" aria-label={label} className="absolute inset-0 touch-none" data-testid="chart-full-canvas" />
      {failed ? (
        <div className="absolute inset-0 grid place-items-center rounded-2xl px-4 text-center text-[14px] text-sub" style={{ background: "var(--surface-2)" }}>
          Couldn&apos;t start the chart. Reload the page to try again.
        </div>
      ) : null}
    </>
  );
}
