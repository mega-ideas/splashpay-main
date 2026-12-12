"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Cards, ChartBar, ChartLineUp, CaretRight, Coins, Lightning, Plant, ShieldCheck } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { RiseIn } from "@/components/glass/rise";
import { CoinBadge } from "@/components/market/coin-badge";
import { PriceSource } from "@/components/market/price-source";
import { TabHeader } from "@/components/shell/tab-header";
import { LevelGate, LevelSheet } from "@/components/trade/level-gate";
import { useJson } from "@/lib/client/hooks";
import { useTradeLevel } from "@/lib/client/trade-level";
import { hasShariahRuling } from "@/lib/coin-listings";
import { coinHref, formatPct, formatPrice, trendOf, type MarketListResponse } from "@/lib/market";
import { cn } from "@/lib/cn";

/**
 * Trade's Home: Spot (Shariah screening per coin), today's coins and a door to
 * Earn. With PERPS_ENABLED, Perpetual sits beside Spot (not Shariah-compliant)
 * and the one-time experience question runs; with COLLECT_ENABLED there's a
 * door to Collectibles. Both are off by default (round 1).
 *
 * `concepts` adds the two design-only doors, ETFs and Spot markets, which is
 * where their own back arrows point. They appear only with the flag that
 * makes those routes exist at all, so Trade can never link to a 404.
 */
export function TradeHome({ perps = false, collect = false, concepts = false }: { perps?: boolean; collect?: boolean; concepts?: boolean }) {
  const level = useTradeLevel();
  const [change, setChange] = useState(false);
  const list = useJson<MarketListResponse>("/api/market?segment=top&vs=myr", {
    refreshMs: 60_000,
  });
  const movers = (list.data?.rows ?? []).slice(0, 5);

  return (
    <RiseIn className="flex flex-col gap-4">
      {perps ? <LevelGate /> : null}
      <TabHeader title="Trade" />

      <div data-rise className={cn("grid gap-2.5", perps ? "grid-cols-2" : "grid-cols-1")}>
        <Link href="/market" className={cn("press flex flex-col rounded-[24px] p-4", perps ? "min-h-[196px]" : "min-h-[140px]")} style={{ background: "var(--chip-green-bg)" }}>
          <Orb tone="green" size="md">
            <ShieldCheck size={22} weight="fill" />
          </Orb>
          <span className="mt-auto text-[20px] font-bold tracking-tight">Spot</span>
          <span className="mt-0.5 text-[13px] text-sub">Buy and hold. No leverage. Buy with ringgit on Hata.</span>
          <span className="mt-2 w-fit whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: "var(--surface)", color: "var(--green-text)" }}>
            Shariah screening
          </span>
        </Link>
        {perps ? (
          <Link href="/trade/perps" className="press flex min-h-[196px] flex-col rounded-[24px] p-4" style={{ background: "var(--chip-red-bg)" }}>
            <Orb tone="red" size="md">
              <Lightning size={22} weight="fill" />
            </Orb>
            <span className="mt-auto text-[20px] font-bold tracking-tight">Perpetual</span>
            <span className="mt-0.5 text-[13px] text-sub">Market data for Jupiter Perps. Splashz places no trades.</span>
            <span className="mt-2 w-fit whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: "var(--surface)", color: "var(--red-text)" }}>
              Not Shariah-compliant
            </span>
          </Link>
        ) : null}
      </div>

      {perps && level ? (
        <GlassCard className="flex items-center gap-3 px-4 py-2">
          <span className="min-w-0 flex-1 text-[14px]">
            <span className="text-sub">Your level · </span>
            <strong>{level === "new" ? "New to futures" : "Experienced"}</strong>
          </span>
          <button type="button" onClick={() => setChange(true)} className="press min-h-11 shrink-0 px-1 text-[14px] font-semibold text-accent">
            Change
          </button>
        </GlassCard>
      ) : null}

      <section data-rise aria-labelledby="trade-today" className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-1">
          <h2 id="trade-today" className="text-[17px] font-semibold tracking-tight">
            Coins today
          </h2>
          <Link href="/market" className="press flex min-h-11 items-center gap-0.5 text-[13px] font-semibold text-accent">
            All coins
            <CaretRight size={13} weight="bold" aria-hidden="true" />
          </Link>
        </div>
        <GlassCard rise={false} className="p-2">
          {movers.length === 0 ? (
            <p className="p-3 text-[14px] text-sub">{list.error ? `Couldn't load prices. ${list.error}` : "Loading prices…"}</p>
          ) : (
            <ul>
              {movers.map((r) => {
                const trend = trendOf(r.change24h);
                return (
                  <li key={r.id}>
                    <Link href={coinHref(r.id, "myr")} className="press flex min-h-14 items-center gap-3 rounded-2xl px-2">
                      <CoinBadge symbol={r.symbol} image={r.image} size={34} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold">{r.name}</span>
                        <span className="flex items-center gap-1.5 text-[12px] text-sub">
                          {r.symbol}
                          {hasShariahRuling(r.id) ? (
                            <span
                              className="rounded-full px-1.5 text-[11px] font-semibold leading-[18px]"
                              style={{
                                background: "var(--chip-green-bg)",
                                color: "var(--green-text)",
                              }}
                            >
                              Shariah
                            </span>
                          ) : null}
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="tabular block text-[14px] font-semibold">{formatPrice(r.price, "myr")}</span>
                        <span className={cn("tabular block text-[12px] font-semibold", trend === "up" ? "text-green" : trend === "down" ? "text-red" : "text-sub")}>
                          {formatPct(r.change24h)}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </GlassCard>
      </section>

      <div data-rise className={cn("grid gap-2.5", collect ? "grid-cols-2" : "grid-cols-1")}>
        {collect ? (
          <Link href="/trade/collectibles" className="glass press flex flex-col gap-2 p-4">
            <Orb tone="pink" size="md">
              <Cards size={22} weight="fill" />
            </Orb>
            <span className="text-[16px] font-semibold">Collectibles</span>
            <span className="text-[12.5px] text-sub">Graded trading cards as tokens</span>
          </Link>
        ) : null}
        <Link href="/grow" className="glass press flex flex-col gap-2 p-4">
          <Orb tone="teal" size="md">
            <Plant size={22} weight="fill" />
          </Orb>
          <span className="flex items-center gap-1 text-[16px] font-semibold">
            Earn <ArrowRight size={14} weight="bold" aria-hidden="true" />
          </span>
          <span className="text-[12.5px] text-sub">Stablecoin yield, variable</span>
        </Link>
      </div>

      {concepts ? (
        <div data-rise className="grid grid-cols-2 gap-2.5">
          <Link href="/etfs" className="glass press flex flex-col gap-2 p-4">
            <Orb tone="teal" size="md">
              <ChartBar size={22} weight="fill" />
            </Orb>
            <span className="flex items-center gap-1.5 text-[16px] font-semibold">
              ETFs
              <span className="rounded-[8px] px-1.5 py-0.5 text-[11px] font-semibold" style={{ background: "var(--well-strong)", color: "var(--text-sub)" }}>
                Concept
              </span>
            </span>
            <span className="text-[12.5px] text-sub">Funds by a licensed fund manager</span>
          </Link>
          <Link href="/spot" className="glass press flex flex-col gap-2 p-4">
            <Orb tone="gold" size="md">
              <Coins size={22} weight="fill" />
            </Orb>
            <span className="flex items-center gap-1.5 text-[16px] font-semibold">
              Spot
              <span className="rounded-[8px] px-1.5 py-0.5 text-[11px] font-semibold" style={{ background: "var(--well-strong)", color: "var(--text-sub)" }}>
                Concept
              </span>
            </span>
            <span className="text-[12.5px] text-sub">Buy and sell at the market price</span>
          </Link>
        </div>
      ) : null}

      <p data-rise className="flex items-center justify-center gap-1.5 px-1 text-center text-[12px] text-sub">
        <ChartLineUp size={14} aria-hidden="true" />
        Splashz never holds your money. Trades happen on the exchange you choose.
      </p>
      <PriceSource asOf={list.data?.asOf ?? null} stale={Boolean(list.data?.stale)} />
      {perps ? <LevelSheet open={change} onClose={() => setChange(false)} /> : null}
    </RiseIn>
  );
}
