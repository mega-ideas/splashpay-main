"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "motion/react";
import { ArrowClockwise, ChartLineUp, Eye, ShoppingBag, WarningCircle } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { PillButton } from "@/components/glass/pill-button";
import { SubPage } from "@/components/shell/sub-page";
import { BuySheet } from "@/components/market/buy-sheet";
import { CoinBadge } from "@/components/market/coin-badge";
import { PerpsSheet } from "@/components/market/perps-sheet";
import { PriceChart } from "@/components/market/price-chart";
import { PriceSource } from "@/components/market/price-source";
import { UnitToggle } from "@/components/market/unit-toggle";
import { useJson } from "@/lib/client/hooks";
import { RANGES, RANGE_INFO, formatCompact, formatPct, formatPrice, trendOf, type CoinDetailResponse, type Range, type Vs } from "@/lib/market";
import { SHEET_SPRING } from "@/lib/motion";
import { cn } from "@/lib/cn";

export function CoinDetailScreen({ id, initialVs }: { id: string; initialVs: Vs }) {
  const [vs, setVs] = useState<Vs>(initialVs);
  const [range, setRange] = useState<Range>("7D");
  const [sheet, setSheet] = useState<"none" | "buy" | "perps">("none");
  const q = useJson<CoinDetailResponse>(`/api/market/${encodeURIComponent(id)}?vs=${vs}&range=${range}`, { refreshMs: 60_000 });
  // Header and stats can show the last answer for this unit while a new range loads.
  const d = q.data && q.data.id === id && q.data.vs === vs ? q.data : null;
  const chartReady = d !== null && d.range === range;

  const pickVs = (v: Vs) => {
    setVs(v);
    window.history.replaceState(window.history.state, "", `/market/${encodeURIComponent(id)}${v === "usd" ? "?vs=usd" : ""}`);
  };

  const change = chartReady ? (d.chart?.change ?? (range === "24H" ? d.change24h : null)) : null;
  const trend = trendOf(change);
  const back = `/market${vs === "usd" ? "?vs=usd" : ""}`;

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
              <p className="amount tabular text-[44px] leading-tight">{formatPrice(d.price, vs)}</p>
              <p className={cn("mt-1 text-[15px] font-semibold", trend === "up" ? "text-green" : trend === "down" ? "text-red" : "text-sub")}>
                {chartReady ? `${formatPct(change)} · ${RANGE_INFO[range].words}` : q.error ? RANGE_INFO[range].words : "Loading…"}
              </p>
            </div>

            {chartReady ? (
              <PriceChart values={(d.chart?.points ?? []).map((p) => p[1])} vs={vs} trend={trend} label={`${d.name} price, ${RANGE_INFO[range].words}`} />
            ) : q.error ? (
              <div className="grid h-[168px] place-items-center rounded-2xl px-4 text-center text-[14px] text-sub" style={{ background: "var(--surface-2)" }}>
                Couldn&apos;t load the chart. {q.error}
              </div>
            ) : (
              <div className="h-[168px] animate-pulse rounded-2xl" style={{ background: "var(--chip-neutral-bg)" }} aria-label="Loading chart" />
            )}

            <div role="radiogroup" aria-label="Time range" className="flex rounded-full p-1" style={{ background: "var(--chip-neutral-bg)" }}>
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={range === r}
                  onClick={() => setRange(r)}
                  className={cn("relative min-h-11 flex-1 rounded-full text-[13px] font-semibold", range === r ? "text-[var(--btn-primary-text)]" : "text-sub")}
                >
                  {range === r ? <motion.span layoutId="market-range-pill" className="btn-primary absolute inset-0 rounded-full" transition={SHEET_SPRING} /> : null}
                  <span className="relative">{r}</span>
                </button>
              ))}
            </div>
          </GlassCard>

          <GlassCard data-rise className="grid grid-cols-2 gap-x-4 gap-y-3 p-5">
            <Stat label="Market cap" value={formatCompact(d.marketCap, vs)} />
            <Stat label="Volume 24h" value={formatCompact(d.volume24h, vs)} />
            <Stat label="Rank" value={d.rank ? `#${d.rank}` : "–"} />
            <Stat label="Fully diluted" value={formatCompact(d.fdv, vs)} />
          </GlassCard>

          <div data-rise>
            <PriceSource asOf={d.asOf} stale={d.stale} />
          </div>

          {d.watchOnly ? (
            <GlassCard data-rise className="flex items-start gap-3 p-4">
              <Eye size={22} className="mt-0.5 shrink-0 text-sub" />
              <p className="text-[14px] text-sub">Watch only. Tokenized stocks aren&apos;t offered to users in Malaysia, so there&apos;s no buy button.</p>
            </GlassCard>
          ) : (
            <div data-rise className="flex gap-2.5">
              {d.perps ? (
                <PillButton variant="secondary" size="lg" className="flex-1" onClick={() => setSheet("perps")}>
                  <ChartLineUp size={20} />
                  Trade perps
                </PillButton>
              ) : null}
              <PillButton size="lg" className="flex-[1.5]" onClick={() => setSheet("buy")}>
                <ShoppingBag size={20} />
                Buy {d.symbol}
              </PillButton>
            </div>
          )}

          <BuySheet open={sheet === "buy"} onClose={() => setSheet("none")} symbol={d.symbol} />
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

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[13px] text-sub">{label}</p>
      <p className="tabular text-[16px] font-semibold">{value}</p>
    </div>
  );
}

function DetailSkeleton() {
  const block = { background: "var(--chip-neutral-bg)" };
  return (
    <GlassCard data-rise className="flex flex-col gap-4 p-5" aria-busy="true" aria-label="Loading prices">
      <span className="h-11 w-11 animate-pulse rounded-full" style={block} />
      <span className="h-11 w-48 animate-pulse rounded-xl" style={block} />
      <span className="h-[168px] animate-pulse rounded-2xl" style={block} />
      <span className="h-12 animate-pulse rounded-full" style={block} />
    </GlassCard>
  );
}
