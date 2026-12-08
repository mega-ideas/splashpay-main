"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, GraduationCap, Warning } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { RiseIn } from "@/components/glass/rise";
import { CoinBadge } from "@/components/market/coin-badge";
import { PerpsSheet, PERPS_RISKS } from "@/components/market/perps-sheet";
import { PriceSource } from "@/components/market/price-source";
import { TabHeader } from "@/components/shell/tab-header";
import { LevelGate } from "@/components/trade/level-gate";
import { TradeSwitch } from "@/components/trade/trade-switch";
import { useJson } from "@/lib/client/hooks";
import { useTradeLevel } from "@/lib/client/trade-level";
import { formatPct, formatPrice, trendOf, type MarketListResponse } from "@/lib/market";
import { cn } from "@/lib/cn";

/** The markets Jupiter Perps lists (checked 8 Dec 2026): SOL, ETH and BTC. */
const PERP_MARKETS = [
  { id: "solana", symbol: "SOL" },
  { id: "ethereum", symbol: "ETH" },
  { id: "bitcoin", symbol: "BTC" },
] as const;

/**
 * Perpetual: a warning first, then the three markets with live CoinGecko
 * prices. Long and Short open Jupiter Perps after the risk sheet; Splashz
 * places no perps trades itself (trading inside Splashz is coming soon).
 */
export function PerpsScreen() {
  const level = useTradeLevel();
  const [sheet, setSheet] = useState(false);
  const [pick, setPick] = useState<string>("solana");
  const list = useJson<MarketListResponse>("/api/market?segment=top&vs=usd", {
    refreshMs: 60_000,
  });
  const rows = list.data?.rows ?? [];

  return (
    <RiseIn className="flex flex-col gap-4">
      <LevelGate />
      <TabHeader title="Trade" />
      <TradeSwitch active="perps" />

      <section data-rise aria-labelledby="perps-warning" className="rounded-[22px] p-4" style={{ background: "var(--chip-red-bg)" }}>
        <h2 id="perps-warning" className="flex items-center gap-2 text-[16px] font-bold" style={{ color: "var(--red-text)" }}>
          <Warning size={20} weight="fill" aria-hidden="true" />
          Not Shariah-compliant · trade at your own risk
        </h2>
        <ul className="mt-2 flex flex-col gap-1.5">
          {PERPS_RISKS.slice(0, 3).map((r) => (
            <li key={r} className="flex gap-2 text-[13.5px]">
              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--red-text)]" aria-hidden="true" />
              <span>{r}</span>
            </li>
          ))}
          <li className="flex gap-2 text-[13.5px]">
            <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--red-text)]" aria-hidden="true" />
            <span>You&apos;ll trade on an external exchange, Jupiter Perps, with your own wallet. Please be safe.</span>
          </li>
        </ul>
      </section>

      {level === "new" ? (
        <GlassCard className="flex items-center gap-3 p-4">
          <GraduationCap size={26} weight="fill" className="shrink-0 text-green" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-[14px]">You said you&apos;re new to futures. Spot has no leverage and is a safer place to start.</p>
          <Link href="/market" className="press btn-secondary flex min-h-11 shrink-0 items-center rounded-full px-4 text-[14px] font-semibold">
            Spot
          </Link>
        </GlassCard>
      ) : null}

      <section data-rise aria-labelledby="perp-markets" className="flex flex-col gap-2">
        <h2 id="perp-markets" className="px-1 text-[17px] font-semibold tracking-tight">
          Markets
        </h2>
        <GlassCard rise={false} className="p-2">
          <ul role="radiogroup" aria-label="Market">
            {PERP_MARKETS.map((m) => {
              const row = rows.find((r) => r.id === m.id);
              const on = pick === m.id;
              const trend = trendOf(row?.change24h ?? null);
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setPick(m.id)}
                    className={cn("press flex min-h-16 w-full items-center gap-3 rounded-2xl px-2.5 text-left", on && "bg-[var(--chip-neutral-bg)]")}
                  >
                    <CoinBadge symbol={m.symbol} image={row?.image ?? null} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-semibold">{m.symbol}-PERP</span>
                      <span className="block text-[12.5px] text-sub">Perpetual · Jupiter Perps</span>
                    </span>
                    <span className="text-right">
                      <span className="tabular block text-[15px] font-semibold">{row ? formatPrice(row.price, "usd") : "—"}</span>
                      <span className={cn("tabular block text-[12.5px] font-semibold", trend === "up" ? "text-green" : trend === "down" ? "text-red" : "text-sub")}>
                        {row ? formatPct(row.change24h) : list.error ? "No price" : " "}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </GlassCard>
      </section>

      <div data-rise className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setSheet(true)}
          className="press flex min-h-14 items-center justify-center gap-2 rounded-full text-[17px] font-semibold text-white"
          style={{ background: "var(--color-green)" }}
        >
          <ArrowUpRight size={20} weight="bold" aria-hidden="true" />
          Long
        </button>
        <button
          type="button"
          onClick={() => setSheet(true)}
          className="press flex min-h-14 items-center justify-center gap-2 rounded-full text-[17px] font-semibold text-white"
          style={{ background: "var(--color-red)" }}
        >
          <ArrowDownRight size={20} weight="bold" aria-hidden="true" />
          Short
        </button>
      </div>
      <p data-rise className="-mt-1 px-1 text-center text-[12.5px] text-sub">
        Long and Short open Jupiter Perps. Trading inside Splashz is coming soon.
      </p>

      <PriceSource asOf={list.data?.asOf ?? null} stale={Boolean(list.data?.stale)} />
      <PerpsSheet open={sheet} onClose={() => setSheet(false)} />
    </RiseIn>
  );
}
