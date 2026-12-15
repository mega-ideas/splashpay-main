"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowSquareOut, GraduationCap, Info, Warning } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { RiseIn } from "@/components/glass/rise";
import { Sheet } from "@/components/glass/sheet";
import { CoinBadge } from "@/components/market/coin-badge";
import { PerpsSheet, PERPS_RISKS } from "@/components/market/perps-sheet";
import { PriceSource } from "@/components/market/price-source";
import { TabHeader } from "@/components/shell/tab-header";
import { ModeTitle, type MenuOption } from "@/components/market/market-menus";

/**
 * The same two markets, named the same way, so the title means one thing
 * wherever you read it. Perpetuals is reachable here, so neither is "soon".
 */
const PERPS_MODES: MenuOption<"spot" | "perps">[] = [
  { id: "spot", label: "Market", hint: "Buy and sell coins outright" },
  { id: "perps", label: "Perpetuals", hint: "Leveraged, no expiry" },
];
import { LevelGate } from "@/components/trade/level-gate";
import { TradeSwitch } from "@/components/trade/trade-switch";
import { useJson } from "@/lib/client/hooks";
import { useTradeLevel } from "@/lib/client/trade-level";
import { formatPct, formatPrice, trendOf } from "@/lib/market";
import {
  JUP_PERPS_URL,
  formatBpsPct,
  formatHourlyRate,
  formatUsdShort,
  formatUsdWhole,
  formatYearlyRate,
  type PerpMarket,
  type PerpsResponse,
} from "@/lib/perps";
import { cn } from "@/lib/cn";

/**
 * Perpetual (PERPS_ENABLED only). Trade's home when the flag is on.
 *
 * Market data, and only market data. Splashz places no perpetual trades, holds
 * no position and has no Long or Short button: the trade happens in Jupiter
 * Perps, an external exchange, and the one button that leads there goes
 * through a warning first.
 *
 * On-chain figures - open interest, how much of each side's cap is used, pool
 * utilisation and the borrow rate - are read from the Perpetuals program's
 * custody accounts. Price and the 24-hour move are CoinGecko's, the same list
 * the Market tab reads. Everything is in US dollars, because that is what the
 * pool denominates positions in; quoting ringgit beside dollar open interest
 * would only invite people to compare two different things.
 */
export function PerpsScreen() {
  const level = useTradeLevel();
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const perps = useJson<PerpsResponse>("/api/perps?vs=usd", { refreshMs: 60_000 });
  const markets = perps.data?.markets ?? [];

  return (
    <RiseIn className="flex flex-col gap-4">
      <LevelGate />
      <EntryWarning ready={level !== null} />
      <TabHeader
        title="Perpetuals"
        titleControl={
          <ModeTitle
            options={PERPS_MODES}
            value="perps"
            onChange={(m) => {
              if (m === "spot") router.push("/market");
            }}
          />
        }
      />
      <TradeSwitch active="perps" />

      <section data-rise aria-labelledby="perps-warning" className="rounded-[22px] p-4" style={{ background: "var(--chip-red-bg)" }}>
        <h2 id="perps-warning" className="flex items-center gap-2 text-[16px] font-bold" style={{ color: "var(--red-text)" }}>
          <Warning size={20} weight="fill" aria-hidden="true" />
          Not Shariah-compliant · trade at your own risk
        </h2>
        <p className="mt-2 text-[13.5px]">
          Splashz shows these markets and places no trades. There is no Long or Short button here, and no position of yours lives in this app.
        </p>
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

      <section data-rise aria-labelledby="perp-markets" className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between px-1">
          <h2 id="perp-markets" className="text-[17px] font-semibold tracking-tight">
            Markets
          </h2>
          <span className="text-[12px] text-sub">All figures in US$</span>
        </div>
        {perps.error ? (
          <GlassCard rise={false} className="flex items-center gap-3 p-4">
            <p role="alert" className="min-w-0 flex-1 text-[14px] text-sub">
              Couldn&apos;t load Jupiter Perps data. {perps.error}
            </p>
            <button type="button" onClick={perps.reload} className="press btn-secondary min-h-11 shrink-0 rounded-full px-4 text-[14px] font-semibold">
              Try again
            </button>
          </GlassCard>
        ) : markets.length === 0 ? (
          <div aria-label="Loading markets" className="flex flex-col gap-2.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[188px] animate-pulse rounded-[24px]" style={{ background: "var(--chip-neutral-bg)" }} />
            ))}
          </div>
        ) : (
          markets.map((m) => <MarketCard key={m.symbol} m={m} />)
        )}
      </section>

      <div data-rise>
        <button
          type="button"
          onClick={() => setLeaving(true)}
          className="press btn-secondary flex min-h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold"
        >
          View on Jupiter Perps
          <ArrowSquareOut size={18} aria-hidden="true" />
        </button>
      </div>

      <Sources stale={Boolean(perps.data?.stale)} asOf={perps.data?.asOf ?? null} />
      <PerpsSheet open={leaving} onClose={() => setLeaving(false)} />
    </RiseIn>
  );
}

/**
 * The warning that opens every time this screen does.
 *
 * Not once per device, not once per session: every entry. A leveraged market
 * is the one place in the app where someone can lose everything in minutes, so
 * the reminder is worth the friction of a tap, every time, and the person has
 * to close it themselves.
 */
function EntryWarning({ ready }: { ready: boolean }) {
  // Open from the first render rather than from an effect, so the screen
  // behind it is never readable for a frame first. `ready` holds it back
  // until the one-time experience question is answered: two sheets landing
  // on top of each other is how a warning gets tapped away unread.
  const [dismissed, setDismissed] = useState(false);
  return (
    <Sheet open={ready && !dismissed} onClose={() => setDismissed(true)} title="Before you look at perpetuals">
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <Orb tone="red" size="md">
            <Warning size={22} weight="fill" />
          </Orb>
          <div>
            <h3 className="text-[20px] font-bold leading-tight tracking-tight">Perpetuals are high risk</h3>
            <p className="mt-1.5 text-[14px] text-sub">
              This screen shows market data only. Splashz places no perpetual trades and holds none of your money here.
            </p>
          </div>
        </div>
        <ul className="flex flex-col gap-2 rounded-2xl p-4" style={{ background: "var(--chip-red-bg)" }}>
          {PERPS_RISKS.map((r) => (
            <li key={r} className="flex gap-2 text-[14px]">
              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--red-text)]" aria-hidden="true" />
              <span>{r}</span>
            </li>
          ))}
        </ul>
        <PillButton size="lg" onClick={() => setDismissed(true)}>
          I understand
        </PillButton>
      </div>
    </Sheet>
  );
}

/** One market: price and 24h from CoinGecko, everything else from the chain. */
function MarketCard({ m }: { m: PerpMarket }) {
  const trend = trendOf(m.change24h);
  const longPct = m.longShareBps / 100;
  return (
    <GlassCard rise={false} className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-3">
        <CoinBadge symbol={m.symbol} image={m.image} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-[16.5px] font-bold tracking-tight">{m.symbol}-PERP</p>
          <p className="text-[12.5px] text-sub">
            {m.name} · up to {m.maxLeverageX}x
          </p>
        </div>
        <div className="text-right">
          <p className="tabular text-[16px] font-semibold">{m.price === null ? "—" : formatPrice(m.price, "usd")}</p>
          <p className={cn("tabular text-[12.5px] font-semibold", trend === "up" ? "text-green" : trend === "down" ? "text-red" : "text-sub")}>
            {m.change24h === null ? "No price" : formatPct(m.change24h)}
          </p>
        </div>
      </div>

      {/* Longs and shorts are each a contract against the pool rather than
          against each other, so the bar shows the two sides side by side
          rather than one net figure. */}
      <div>
        <div className="flex items-baseline justify-between text-[12.5px]">
          <span className="font-semibold text-green">Long {formatUsdShort(m.longUsd)}</span>
          <span className="font-semibold text-red">{formatUsdShort(m.shortUsd)} Short</span>
        </div>
        <div
          className="mt-1.5 flex h-2 overflow-hidden rounded-full"
          style={{ background: "var(--well-strong)" }}
          role="img"
          aria-label={`Open interest: ${formatUsdShort(m.longUsd)} long, ${formatUsdShort(m.shortUsd)} short`}
        >
          <span style={{ width: `${longPct}%`, background: "var(--green-text)" }} />
          <span style={{ width: `${100 - longPct}%`, background: "var(--red-text)" }} />
        </div>
        <p className="mt-1.5 text-[11.5px] text-sub">
          {longPct.toFixed(0)}% long · caps {formatUsdShort(m.longCapUsd)} long, {formatUsdShort(m.shortCapUsd)} short
        </p>
      </div>

      <dl className="grid grid-cols-3 gap-2 rounded-2xl p-3" style={{ background: "var(--well)" }}>
        <Stat label="Borrow rate" value={formatHourlyRate(BigInt(m.hourlyRatePct1e8))} sub={`${formatYearlyRate(BigInt(m.yearlyRateBps))} a year`} />
        <Stat label="Pool in use" value={formatBpsPct(m.utilizationBps)} sub="sets the rate" />
        <Stat label="Shorts' entry" value={m.shortAvgPriceUsd > 0 ? formatUsdWhole(m.shortAvgPriceUsd) : "—"} sub="average" />
      </dl>
    </GlassCard>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-[11.5px] text-sub">{label}</dt>
      <dd className="tabular truncate text-[15px] font-bold">{value}</dd>
      <dd className="truncate text-[11px] text-sub">{sub}</dd>
    </div>
  );
}

/**
 * Who each number came from. Two sources sit on this screen and they are not
 * interchangeable, so the line names both rather than crediting one.
 */
function Sources({ stale, asOf }: { stale: boolean; asOf: string | null }) {
  return (
    <div data-rise className="flex flex-col gap-1.5">
      <p className="flex items-start gap-1.5 px-1 text-[12px] text-sub">
        <Info size={14} className="mt-[2px] shrink-0" aria-hidden="true" />
        <span>
          Open interest, pool use and the borrow rate are read from the Jupiter Perpetuals program on Solana. Prices are CoinGecko&apos;s. Jupiter
          charges the borrow fee hourly on the whole position size; the rate moves with how much of the pool is in use.
        </span>
      </p>
      {stale ? <p className="px-1 text-[12px] text-sub">On-chain figures are the last good read.</p> : null}
      <PriceSource asOf={asOf} stale={stale} />
      <p className="px-1 text-[12px] text-sub">
        Perpetuals are not offered in Splashz and are not regulated in Malaysia.{" "}
        <a href={JUP_PERPS_URL} target="_blank" rel="noopener noreferrer" className="underline">
          Jupiter Perps
        </a>{" "}
        is run by Jupiter, not by us.
      </p>
    </div>
  );
}
