"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { motion } from "motion/react";
import { ArrowClockwise, ChartLineUp, WarningCircle } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { PillButton } from "@/components/glass/pill-button";
import { SubPage } from "@/components/shell/sub-page";
import { BuyOptions } from "@/components/market/buy-options";
import { BuySheet } from "@/components/market/buy-sheet";
import { TradeSheet } from "@/components/market/trade-sheet";
import { CandleChart, ChartAttribution, type ChartMode } from "@/components/market/candle-chart";
import { ChartFullScreen } from "@/components/market/chart-fullscreen";
import { CoinBadge } from "@/components/market/coin-badge";
import { About, CoinLinks, KeyStats, ShariahCard } from "@/components/market/coin-profile";
import { TokenCheckCard } from "@/components/token-check/token-check-card";
import { PerpsSheet } from "@/components/market/perps-sheet";
import { publicConfig } from "@/lib/config";
import { PriceSource } from "@/components/market/price-source";
import { UnitToggle } from "@/components/market/unit-toggle";
import { useJson } from "@/lib/client/hooks";
import {
  MARKET_LIST_KEY,
  RANGES,
  RANGE_INFO,
  coinHref,
  isWatchOnly,
  formatPct,
  formatPrice,
  marketBackHref,
  trendOf,
  type CandlesResponse,
  type CoinDetailResponse,
  type Range,
  type Vs,
} from "@/lib/market";
import { SHEET_SPRING } from "@/lib/motion";
import { DEFAULT_COUNTRY, type Country } from "@/lib/regions";
import { cn } from "@/lib/cn";
import { BlueprintArt } from "@/components/blueprint/blueprint-art";

/** Marks the history entry pushed for the full-screen chart, so Back closes it. */
const FULL_CHART = "splashFullChart";

function onFullChartEntry(): boolean {
  const st: unknown = window.history.state;
  return !!st && typeof st === "object" && (st as Record<string, unknown>)[FULL_CHART] === true;
}

const noSubscribe = () => () => {};

/** The Market list's saved query string for this tab (null on the server or without storage). */
function savedListSearch(): string | null {
  try {
    return sessionStorage.getItem(MARKET_LIST_KEY);
  } catch {
    return null;
  }
}

/** The older of two ISO times: a screen is only as fresh as its oldest price. */
function olderIso(a: string, b: string | null): string {
  return b && Date.parse(b) < Date.parse(a) ? b : a;
}

export function CoinDetailScreen({
  id,
  initialVs,
  initialRange = "7D",
  country = DEFAULT_COUNTRY,
}: {
  id: string;
  initialVs: Vs;
  initialRange?: Range;
  /** The visitor's country as the server guessed it; the buy sheet starts there. */
  country?: Country;
}) {
  const [vs, setVs] = useState<Vs>(initialVs);
  const [range, setRange] = useState<Range>(initialRange);
  const [mode, setMode] = useState<ChartMode>("candles");
  const [sheet, setSheet] = useState<"none" | "buy" | "perps">("none");
  // Which side the Buy/Sell sheet is open on, or null when it is closed.
  const [tradeSide, setTradeSide] = useState<"buy" | "sell" | null>(null);
  const [full, setFull] = useState(false);
  const q = useJson<CoinDetailResponse>(`/api/market/${encodeURIComponent(id)}?vs=${vs}`, { refreshMs: 60_000 });
  const k = useJson<CandlesResponse>(`/api/market/${encodeURIComponent(id)}/candles?vs=${vs}&range=${range}`, {
    refreshMs: range === "1D" ? 60_000 : 5 * 60_000,
  });
  // The hooks keep the last answer while a new one loads: only show answers for this coin, unit and range.
  const d = q.data && q.data.id === id && q.data.vs === vs ? q.data : null;
  const chart = k.data && k.data.id === id && k.data.vs === vs && k.data.range === range ? k.data : null;

  const remember = (v: Vs, r: Range) => window.history.replaceState(window.history.state, "", coinHref(id, v, r));
  const pickVs = (v: Vs) => {
    setVs(v);
    remember(v, range);
  };
  const pickRange = (r: Range) => {
    setRange(r);
    remember(vs, r);
  };

  // Full-screen chart. Opening pushes a history entry (same address) so the
  // phone's Back closes it; Close and Escape go back through that entry.
  const openFull = () => {
    window.history.pushState({ ...(window.history.state ?? {}), [FULL_CHART]: true }, "");
    setFull(true);
  };
  const closeFull = useCallback(() => {
    if (onFullChartEntry()) window.history.back();
    else setFull(false);
  }, []);

  // A reload while the chart was open leaves the marked entry on top: unmark it.
  useEffect(() => {
    if (onFullChartEntry()) {
      const { [FULL_CHART]: _drop, ...rest } = window.history.state as Record<string, unknown>;
      window.history.replaceState(rest, "");
    }
  }, []);

  useEffect(() => {
    if (!full) return;
    const onPop = () => {
      if (onFullChartEntry()) return;
      setFull(false);
      // The entry we came back to has the address from before; bring it up to date.
      window.history.replaceState(window.history.state, "", coinHref(id, vs, range));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [full, id, vs, range]);

  const change = chart ? (chart.change ?? (range === "1D" ? (d?.change24h ?? null) : null)) : null;
  const trend = trendOf(change);
  // Back to the list and filter the person came from (saved by the Market list), in this unit.
  const listSearch = useSyncExternalStore(noSubscribe, savedListSearch, () => null);
  const back = marketBackHref(listSearch, vs);
  const words = RANGE_INFO[range].words;

  return (
    <SubPage title={d?.name ?? "Market"} back={back} action={<UnitToggle value={vs} onChange={pickVs} />}>
      {d ? (
        <>
          <GlassCard data-rise className="flex flex-col gap-4 p-5">
            <div className="flex items-center gap-3">
              <CoinBadge symbol={d.symbol} image={d.image} size={44} />
              <p className="text-[14px] text-sub">
                {d.symbol}
                {d.rank ? ` · rank #${d.rank}` : ""}
              </p>
            </div>
            <div>
              <p className="amount tabular text-[40px] leading-tight">{formatPrice(d.price, vs)}</p>
              <p className={cn("mt-1 text-[15px] font-semibold", trend === "up" ? "text-green" : trend === "down" ? "text-red" : "text-sub")}>
                {chart ? `${formatPct(change)} · ${words}` : k.error ? words : "Loading…"}
              </p>
            </div>

            {chart && chart.candles.length > 0 ? (
              <CandleChart
                candles={chart.candles}
                intervalMs={chart.intervalMs}
                vs={vs}
                label={`${d.name} price, ${words}`}
                mode={mode}
                onMode={setMode}
                onExpand={openFull}
              />
            ) : chart || k.error ? (
              <div className="grid h-[240px] place-items-center gap-3 rounded-2xl px-4 text-center text-[14px] text-sub" style={{ background: "var(--surface-2)" }}>
                <BlueprintArt name="market" width={112} className="justify-self-center" />
                <p>{k.error ? `Couldn't load the chart. ${k.error}` : "No chart from CoinGecko right now."}</p>
              </div>
            ) : (
              <div className="h-[340px] animate-pulse rounded-2xl" style={{ background: "var(--chip-neutral-bg)" }} aria-label="Loading chart" />
            )}

            <div role="radiogroup" aria-label="Time range" className="flex rounded-full p-1" style={{ background: "var(--chip-neutral-bg)" }}>
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={range === r}
                  onClick={() => pickRange(r)}
                  className={cn("relative min-h-11 min-w-11 flex-1 rounded-full text-[13px] font-semibold", range === r ? "text-[var(--btn-primary-text)]" : "text-sub")}
                >
                  {range === r ? <motion.span layoutId="market-range-pill" className="btn-primary absolute inset-0 rounded-full" transition={SHEET_SPRING} /> : null}
                  <span className="relative">{RANGE_INFO[r].label}</span>
                </button>
              ))}
            </div>

            <ChartAttribution />
          </GlassCard>

          <div data-rise>
            <PriceSource asOf={olderIso(d.asOf, chart?.asOf ?? null)} stale={d.stale || Boolean(chart?.stale)} />
          </div>

          <KeyStats d={d} />

          {/* What the checks say about the token, above the ways to buy it:
              the point of a check is to be read before the money moves. The
              mint comes from the coin response the page already has, rather
              than a second CoinGecko call that the tests could not stub. */}
          {d.jupiter?.mint ? (
            <div data-rise>
              <TokenCheckCard mint={d.jupiter.mint} />
            </div>
          ) : null}

          <About name={d.name} profile={d.profile} />
          <ShariahCard shariah={d.shariah} />
          <CoinLinks profile={d.profile} />

          <BuyOptions
            symbol={d.symbol}
            stock={d.stock ?? isWatchOnly(d.id)}
            jupiterUrl={d.jupiter?.url ?? null}
            onRegulated={() => setSheet("buy")}
            onTrade={setTradeSide}
          />

          {/* Perps (PERPS_ENABLED only): one link out to Jupiter Perps behind the risk sheet. */}
          {d.perps && publicConfig.perps ? (
            <div data-rise>
              <PillButton variant="secondary" size="lg" onClick={() => setSheet("perps")}>
                <ChartLineUp size={20} />
                Trade perps
              </PillButton>
            </div>
          ) : null}

          {full ? (
            <ChartFullScreen
              coin={id}
              name={d.name}
              price={d.price}
              vs={vs}
              onVs={pickVs}
              range={range}
              onRange={pickRange}
              candles={chart ? chart.candles : null}
              intervalMs={chart?.intervalMs ?? k.data?.intervalMs ?? 3_600_000}
              error={chart ? null : k.error}
              stale={Boolean(chart?.stale) || d.stale}
              asOf={olderIso(d.asOf, chart?.asOf ?? null)}
              mode={mode}
              onMode={setMode}
              onClose={closeFull}
            />
          ) : null}

          <BuySheet open={sheet === "buy"} onClose={() => setSheet("none")} symbol={d.symbol} coinId={d.id} initialCountry={country} />
          <TradeSheet
            open={tradeSide !== null}
            onClose={() => setTradeSide(null)}
            coinId={d.id}
            symbol={d.symbol}
            side={tradeSide ?? "buy"}
            onRegulated={() => setSheet("buy")}
          />
          <PerpsSheet open={sheet === "perps"} onClose={() => setSheet("none")} />
        </>
      ) : q.error ? (
        <GlassCard data-rise className="flex flex-col items-start gap-3 p-5">
          <div className="flex items-start gap-3">
            <WarningCircle size={22} weight="fill" className="mt-0.5 shrink-0 text-red" />
            <p className="text-[15px]">
              <strong>Couldn&apos;t load this coin.</strong> {q.error}
            </p>
          </div>
          <div className="flex gap-2">
            <PillButton variant="secondary" onClick={q.reload}>
              <ArrowClockwise size={18} />
              Try again
            </PillButton>
            <Link href={back} className="press btn-secondary inline-flex min-h-11 items-center rounded-full px-5 text-[15px] font-semibold">
              Back to Market
            </Link>
          </div>
        </GlassCard>
      ) : (
        <DetailSkeleton />
      )}
    </SubPage>
  );
}

function DetailSkeleton() {
  const block = { background: "var(--chip-neutral-bg)" };
  return (
    <GlassCard data-rise className="flex flex-col gap-4 p-5" aria-busy="true" aria-label="Loading prices">
      <span className="h-11 w-11 animate-pulse rounded-full" style={block} />
      <span className="h-11 w-48 animate-pulse rounded-xl" style={block} />
      <span className="h-[340px] animate-pulse rounded-2xl" style={block} />
      <span className="h-12 animate-pulse rounded-full" style={block} />
    </GlassCard>
  );
}
