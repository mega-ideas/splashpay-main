"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowClockwise, Check, MagnifyingGlass, WarningCircle } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { RiseIn } from "@/components/glass/rise";
import { PillButton } from "@/components/glass/pill-button";
import { CoinBadge } from "@/components/market/coin-badge";
import { PriceSource } from "@/components/market/price-source";
import { Sparkline } from "@/components/market/sparkline";
import { UnitToggle } from "@/components/market/unit-toggle";
import { TabHeader } from "@/components/shell/tab-header";
import { LevelGate } from "@/components/trade/level-gate";
import { TradeSwitch } from "@/components/trade/trade-switch";
import { useJson } from "@/lib/client/hooks";
import { LISTINGS_CHECKED, SC_DIGITAL_ASSETS_URL, hasShariahRuling } from "@/lib/coin-listings";
import {
  COIN_FILTERS,
  COIN_FILTER_LABEL,
  SEGMENTS,
  SEGMENT_INFO,
  MARKET_LIST_KEY,
  coinHref,
  formatPct,
  marketListHref,
  matchCoins,
  formatPrice,
  trendOf,
  type CoinFilter,
  type MarketListResponse,
  type MarketRow,
  type Segment,
  type Vs,
} from "@/lib/market";
import { SHEET_SPRING } from "@/lib/motion";
import { cn } from "@/lib/cn";
import { BlueprintArt } from "@/components/blueprint/blueprint-art";

const NOTES: Partial<Record<Segment, string>> = {
  top: "Coins you can buy with ringgit on Hata or Luno Malaysia, both registered with the Securities Commission Malaysia.",
  stocks: "Tokenized US stocks on Solana. You can buy them on Jupiter, which decides where stocks are available. Not available in every country.",
  stable: "Peg checks run before every Splashz payment. On peg means within 1% of US$1 (or RM 1 for MYRC).",
};

/** Keep the chosen list, filter and unit in the address, so Back from a coin returns to them. */
function remember(segment: Segment, vs: Vs, filter: CoinFilter) {
  const href = marketListHref(segment, vs, filter);
  window.history.replaceState(window.history.state, "", href);
  saveListAddress(href);
}

/** Saved for this tab only: the coin page reads it for Back. */
function saveListAddress(href: string) {
  try {
    sessionStorage.setItem(MARKET_LIST_KEY, href.slice("/market".length));
  } catch {
    /* storage off: Back keeps only the unit */
  }
}

export function MarketScreen({
  initialSegment,
  initialVs,
  initialFilter = "shariah",
  shariahEnabled = true,
  stocksEnabled = false,
  perpsEnabled = false,
}: {
  initialSegment: Segment;
  initialVs: Vs;
  initialFilter?: CoinFilter;
  /** SHARIAH_SCREENING_ENABLED: off hides the Shariah filter, chips and source line. */
  shariahEnabled?: boolean;
  /** STOCKS_ENABLED: off hides the Stocks list (round 1). */
  stocksEnabled?: boolean;
  /** PERPS_ENABLED: off means Spot only, so no Spot/Perpetual switch (round 1). */
  perpsEnabled?: boolean;
}) {
  const [segment, setSegment] = useState<Segment>(initialSegment);
  const [vs, setVs] = useState<Vs>(initialVs);
  const [chosenFilter, setFilter] = useState<CoinFilter>(initialFilter);
  // Not remembered and not in the URL: a search is a glance, not a place.
  const [query, setQuery] = useState("");
  // The list this page opened on, for a coin page's Back (later picks save themselves).
  useEffect(() => saveListAddress(marketListHref(initialSegment, initialVs, initialFilter)), [initialSegment, initialVs, initialFilter]);
  // With Shariah status switched off there's no Shariah filter: everything shows.
  const filter: CoinFilter = shariahEnabled ? chosenFilter : "all";
  const list = useJson<MarketListResponse>(`/api/market?segment=${segment}&vs=${vs}`, { refreshMs: 60_000 });
  // The hook keeps the last answer while a new one loads: only show it if it's for this list.
  const data = list.data && list.data.segment === segment && list.data.vs === vs ? list.data : null;

  const pick = (s: Segment) => {
    setSegment(s);
    remember(s, vs, filter);
  };
  const pickVs = (v: Vs) => {
    setVs(v);
    remember(segment, v, filter);
  };
  const pickFilter = (f: CoinFilter) => {
    setFilter(f);
    remember(segment, vs, f);
  };
  const coins = segment === "top";
  const listed = data ? (coins && filter === "shariah" ? data.rows.filter((r) => hasShariahRuling(r.id)) : data.rows) : null;
  // Search narrows what the chips already chose, so the two read as one list.
  const rows = listed ? matchCoins(listed, query) : null;
  const searching = query.trim().length > 0;
  const segments = SEGMENTS.filter((s) => s !== "stocks" || stocksEnabled);

  return (
    <RiseIn className="flex flex-col gap-4">
      {perpsEnabled ? <LevelGate /> : null}
      <TabHeader title="Trade" actions={<UnitToggle value={vs} onChange={pickVs} />} />
      {perpsEnabled ? <TradeSwitch active="spot" /> : null}
      <p data-rise className="-mt-1 px-1 text-[13px] text-sub">
        No leverage · prices by CoinGecko · buy on a regulated exchange like Hata
      </p>

      <div data-rise role="tablist" aria-label="Market lists" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
        {segments.map((s) => {
          const on = s === segment;
          return (
            <button
              key={s}
              type="button"
              role="tab"
              id={`market-tab-${s}`}
              aria-selected={on}
              aria-controls="market-panel"
              onClick={() => pick(s)}
              className={cn(
                "press relative min-h-11 shrink-0 rounded-full px-3.5 text-[14px] font-semibold",
                on ? "text-[var(--btn-primary-text)]" : "text-ink",
              )}
              style={on ? undefined : { background: "var(--chip-neutral-bg)" }}
            >
              {on ? <motion.span layoutId="market-seg-pill" className="btn-primary absolute inset-0 rounded-full" transition={SHEET_SPRING} /> : null}
              <span className="relative">{SEGMENT_INFO[s].label}</span>
            </button>
          );
        })}
      </div>

      <div id="market-panel" role="tabpanel" aria-labelledby={`market-tab-${segment}`} className="flex flex-col gap-3">
        <label className="glass flex items-center gap-2 px-4" style={{ borderRadius: 999 }}>
          <MagnifyingGlass size={20} className="text-sub" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${SEGMENT_INFO[segment].label.toLowerCase()}`}
            aria-label={`Search ${SEGMENT_INFO[segment].label.toLowerCase()}`}
            autoComplete="off"
            className="min-h-12 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-sub"
          />
        </label>
        {coins && shariahEnabled ? <CoinFilterChips value={filter} onChange={pickFilter} /> : null}
        {NOTES[segment] ? <p className="px-1 text-[13px] text-sub">{NOTES[segment]}</p> : null}

        {rows ? (
          <MarketList rows={rows} segment={segment} vs={vs} shariah={coins && shariahEnabled} query={searching ? query.trim() : null} />
        ) : list.error ? (
          <GlassCard rise={false} className="flex flex-col items-start gap-3 p-5">
            <div className="flex items-start gap-3">
              <WarningCircle size={22} weight="fill" className="mt-0.5 shrink-0 text-red" />
              <p className="text-[15px]">
                <strong>Couldn&apos;t load prices.</strong> {list.error}
              </p>
            </div>
            <PillButton variant="secondary" onClick={list.reload}>
              <ArrowClockwise size={18} />
              Try again
            </PillButton>
          </GlassCard>
        ) : (
          <ListSkeleton />
        )}

        {coins ? <ListingsSource shariah={shariahEnabled} /> : null}
        <PriceSource asOf={data?.asOf ?? null} stale={Boolean(data?.stale)} />
      </div>
    </RiseIn>
  );
}

/** "Shariah-compliant" (coins with an SC Shariah ruling) or All (everything on Hata and Luno). */
function CoinFilterChips({ value, onChange }: { value: CoinFilter; onChange: (f: CoinFilter) => void }) {
  return (
    <div role="radiogroup" aria-label="Which coins" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
      {COIN_FILTERS.map((f) => {
        const on = value === f;
        return (
          <button
            key={f}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(f)}
            className={cn(
              "press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold",
              on ? "border-ink text-ink" : "border-line text-sub",
            )}
            style={{ background: on ? "var(--surface)" : "transparent" }}
          >
            {on ? <Check size={14} weight="bold" aria-hidden="true" /> : null}
            {COIN_FILTER_LABEL[f]}
          </button>
        );
      })}
    </div>
  );
}

/** Where the Coins list and its Shariah status come from. */
function ListingsSource({ shariah }: { shariah: boolean }) {
  return (
    <p className="px-1 text-[12px] text-sub">
      {shariah ? (
        <>
          Shariah status:{" "}
          <a href={SC_DIGITAL_ASSETS_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            SC Shariah Advisory Council
          </a>{" "}
          ·{" "}
        </>
      ) : null}
      Lists from Hata and Luno, checked {LISTINGS_CHECKED}
    </p>
  );
}

function ListSkeleton() {
  return (
    <GlassCard rise={false} className="flex flex-col gap-1 p-2" aria-busy="true" aria-label="Loading prices">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="flex min-h-14 items-center gap-3 px-2">
          <span className="h-9 w-9 shrink-0 animate-pulse rounded-full" style={{ background: "var(--chip-neutral-bg)" }} />
          <span className="h-4 flex-1 animate-pulse rounded-lg" style={{ background: "var(--chip-neutral-bg)" }} />
          <span className="h-4 w-20 animate-pulse rounded-lg" style={{ background: "var(--chip-neutral-bg)" }} />
        </div>
      ))}
    </GlassCard>
  );
}

function MarketList({ rows, segment, vs, shariah, query = null }: { rows: MarketRow[]; segment: Segment; vs: Vs; shariah: boolean; query?: string | null }) {
  if (rows.length === 0) {
    // Two different nothings. With a search on, the list is not empty - the
    // query just missed, and saying CoinGecko has nothing would be false.
    return (
      <GlassCard rise={false} className="flex flex-col items-center gap-3 p-5 text-center">
        <BlueprintArt name="watchlist" width={112} />
        <p className="text-[15px] text-sub">
          {query ? `No coin here matches \u201c${query}\u201d.` : "CoinGecko has nothing in this list right now."}
        </p>
      </GlassCard>
    );
  }
  const showRank = segment === "top";
  return (
    <GlassCard rise={false} className="p-2">
      <div className="flex items-center gap-2.5 px-2 pb-1 pt-1.5 text-[12px] font-semibold text-sub" aria-hidden="true">
        <span className="flex-1">{showRank ? "# Coin" : segment === "stocks" ? "Stock" : "Coin"}</span>
        {segment === "stable" ? null : <span className="w-12 text-center">7 days</span>}
        <span className="min-w-[84px] text-right">{segment === "stable" ? "Price · peg" : "Price · 24h"}</span>
      </div>
      <ul className="flex flex-col">
        {rows.map((r) => (
          <li key={r.id}>
            <Row row={r} segment={segment} vs={vs} showRank={showRank} shariah={shariah && hasShariahRuling(r.id)} />
          </li>
        ))}
      </ul>
    </GlassCard>
  );
}

function Row({ row, segment, vs, showRank, shariah }: { row: MarketRow; segment: Segment; vs: Vs; showRank: boolean; shariah: boolean }) {
  const trend = trendOf(row.change24h);
  // MYRC is always shown in RM: its peg is RM 1.
  const priceVs: Vs = row.peg?.against === "MYR" ? "myr" : vs;
  const sub = segment === "stocks" ? `${row.symbol} · xStocks` : row.symbol;
  return (
    <Link
      href={coinHref(row.id, vs)}
      className="press flex min-h-14 items-center gap-2.5 rounded-2xl px-2 py-1.5 hover:bg-[var(--chip-neutral-bg)]"
    >
      {showRank ? <span className="tabular w-5 shrink-0 text-right text-[12px] text-sub">{row.rank ?? ""}</span> : null}
      <CoinBadge symbol={row.symbol} image={row.image} size={36} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold leading-tight">{row.name}</span>
        <span className="flex min-w-0 items-center gap-1.5 text-[12px] text-sub">
          {/* Tickers are short: keep the whole ticker and let the chip sit after it. */}
          <span className={shariah ? "shrink-0" : "truncate"}>{sub}</span>
          {shariah ? (
            <span className="shrink-0 rounded-full px-1.5 text-[11px] font-semibold leading-[18px]" style={{ background: "var(--chip-green-bg)", color: "var(--green-text)" }}>
              Shariah
            </span>
          ) : null}
        </span>
      </span>
      {segment === "stable" ? null : <Sparkline values={row.spark} width={48} />}
      <span className="min-w-[84px] shrink-0 text-right">
        <span className="tabular block text-[14px] font-semibold">{formatPrice(row.price, priceVs)}</span>
        {row.peg ? (
          <span className={cn("block text-[12px] font-semibold", row.peg.status === "on" ? "text-green" : "text-red")}>
            {row.peg.status === "on" ? "On peg" : "Off peg"}
          </span>
        ) : (
          <span className={cn("tabular block text-[12px] font-semibold", trend === "up" ? "text-green" : trend === "down" ? "text-red" : "text-sub")}>
            {formatPct(row.change24h)}
          </span>
        )}
      </span>
    </Link>
  );
}
