"use client";

import { useState } from "react";
import Link from "next/link";
import { CaretRight, Info, Plant } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { Switch } from "@/components/me/switch";
import { SoonChip, TagChip } from "@/components/grow/bits";
import { useJson } from "@/lib/client/hooks";
import { cn } from "@/lib/cn";
import type { EarnResponse } from "@/components/grow/earn-flow";
import {
  EARN_RISK,
  JUPITER_LEND_USDC,
  RISK_ALL_CAN_LOSE,
  RISK_BASIS,
  RISK_LABEL,
  RISK_MEANING,
  RISK_ORDER,
  VAULTS,
  filterVaults,
  groupByRisk,
  rateDisplay,
  updatedAgo,
  yieldsAsOf,
  type VaultFilter,
  type VaultRow,
  type YieldsResponse,
} from "@/lib/yields";

const FILTERS: Array<{ value: VaultFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "USDC", label: "USDC" },
  { value: "USDT", label: "USDT" },
  { value: "lower", label: "Lower risk" },
];

const TONE = { lower: "green", medium: "gold", higher: "red" } as const satisfies Record<VaultRow["risk"], OrbTone>;

/** Big 30-day average, today's rate small under it; "unavailable" when there's no number. */
function RateCell({ avgBps, todayBps, loading }: { avgBps: number | null; todayBps: number | null; loading: boolean }) {
  const r = rateDisplay(avgBps, todayBps);
  const none = avgBps === null && todayBps === null;
  return (
    <span className="text-right">
      <span className={cn("tabular block text-[17px] font-bold", (loading || none) && "text-[14px] text-sub")}>{loading ? "–" : r.big}</span>
      <span className="block text-[11px] text-sub">{loading ? "loading" : r.small}</span>
    </span>
  );
}

function VaultLine({ v, loading, first }: { v: VaultRow; loading: boolean; first?: boolean }) {
  return (
    <Link href={`/grow/${v.slug}`} className={cn("press flex min-h-[68px] items-center gap-3 py-3", !first && "border-t border-line")}>
      <Orb tone={TONE[v.risk]} size="md">
        <span className="text-[11px] font-bold">{v.asset}</span>
      </Orb>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-bold">{v.name}</span>
        <span className="block truncate text-[13px] text-sub">{v.blurb}</span>
        {!v.actionable ? <SoonChip label="Deposits coming soon" className="mt-1 inline-block px-2 py-0.5 text-[11px]" /> : null}
      </span>
      <RateCell avgBps={v.apy30dBps} todayBps={v.apyBps} loading={loading} />
      <CaretRight size={16} className="shrink-0 text-sub" aria-hidden="true" />
    </Link>
  );
}

export function ExploreScreen() {
  const yields = useJson<YieldsResponse>("/api/yields");
  const earn = useJson<EarnResponse>("/api/earn");
  const [filter, setFilter] = useState<VaultFilter>("all");
  const [showHigher, setShowHigher] = useState(false);
  const [howRisk, setHowRisk] = useState(false);
  const [now] = useState(() => Date.now());

  // Rows come from the fixed list; rates from DeFiLlama when it answered.
  const rows: VaultRow[] = VAULTS.map((v) => {
    const y = yields.data?.vaults.find((r) => r.slug === v.slug);
    return { ...v, apyBps: y?.apyBps ?? null, apy30dBps: y?.apy30dBps ?? null, tvlUsd: y?.tvlUsd ?? null, asOf: y?.asOf ?? null };
  });

  // Jupiter Lend USDC: same numbers as the Grow tab (30-day avg big, today small).
  const jl = rows.find((r) => r.slug === JUPITER_LEND_USDC)!;
  const jlAvg = earn.data?.avg30dBps ?? jl.apy30dBps;
  const jlToday = earn.data?.vault.rateBps ?? jl.apyBps;

  const shown = filterVaults(rows, filter, showHigher);
  const featured = shown.find((r) => r.slug === JUPITER_LEND_USDC);
  const groups = groupByRisk(shown.filter((r) => r.slug !== JUPITER_LEND_USDC));
  const hiddenHigher = !showHigher && filterVaults(rows, filter, true).some((r) => r.risk === "higher");
  const llamaDown = Boolean(yields.error) || (yields.data !== null && !yields.data.available);
  const age = yields.data?.available ? updatedAgo(yieldsAsOf(yields.data), now) : null;

  return (
    <>
      <div data-rise role="radiogroup" aria-label="Filter vaults" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            role="radio"
            aria-checked={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={cn("press min-h-11 shrink-0 rounded-full px-4 text-[14px] font-semibold", filter === f.value ? "btn-primary" : "btn-secondary border border-line")}
          >
            {f.label}
          </button>
        ))}
      </div>

      {llamaDown ? (
        <p data-rise role="status" className="rounded-2xl px-3.5 py-2 text-[13px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
          DeFiLlama isn&apos;t answering, so other vaults&apos; rates are unavailable right now.
        </p>
      ) : null}

      <p data-rise className="-mt-1 px-1 text-[12px] text-sub">
        30-day average{age ? ` · DeFiLlama, ${age}${yields.data?.stale ? " (last good copy)" : ""}` : ""}
      </p>

      {featured ? (
        <section data-rise aria-label="Available in Splashz now">
          <p className="mb-2 px-1 text-[14px] font-semibold text-sub">Available in Splashz now</p>
          <GlassCard rise={false} strong className="px-4">
            <Link href={`/grow/${featured.slug}`} className="press flex min-h-[72px] items-center gap-3 py-3">
              <Orb tone="green" size="md">
                <Plant size={20} weight="fill" />
              </Orb>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold">{featured.name}</span>
                <span className="block text-[13px] text-sub">{featured.blurb}</span>
              </span>
              <RateCell avgBps={jlAvg} todayBps={jlToday} loading={earn.loading && jlAvg === null} />
              <CaretRight size={16} className="shrink-0 text-sub" aria-hidden="true" />
            </Link>
          </GlassCard>
        </section>
      ) : null}

      {groups.map((g) => (
        <section key={g.risk} data-rise aria-label={RISK_LABEL[g.risk]}>
          <p className="mb-2 px-1 text-[14px] font-semibold text-sub">{RISK_LABEL[g.risk]}</p>
          <GlassCard rise={false} className="px-4">
            {g.rows.map((v, i) => (
              <VaultLine key={v.slug} v={v} first={i === 0} loading={yields.loading} />
            ))}
          </GlassCard>
        </section>
      ))}

      {shown.length === 0 && !hiddenHigher ? (
        <p data-rise className="px-1 text-[14px] text-sub">
          No vaults match that filter.
        </p>
      ) : null}

      <GlassCard data-rise className="flex items-center gap-3 px-4 py-2">
        <span className="flex-1">
          <span className="block text-[15px] font-semibold">Show higher-risk vaults</span>
          <span className="block text-[13px] text-sub">Higher yield, bigger chance of loss</span>
        </span>
        <Switch checked={showHigher} onChange={setShowHigher} label="Show higher-risk vaults" />
      </GlassCard>

      <GlassCard data-rise className="px-4">
        <button type="button" onClick={() => setHowRisk(true)} className="press flex min-h-14 w-full items-center gap-3 py-2 text-left">
          <Info size={20} className="shrink-0 text-teal" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-semibold">How we rate risk</span>
          <CaretRight size={16} className="shrink-0 text-sub" aria-hidden="true" />
        </button>
      </GlassCard>

      <p data-rise className="px-1 text-[12px] leading-relaxed text-sub">
        Yields from DeFiLlama; the Jupiter Lend USDC rate is from Jupiter. All are conventional (interest-based). Not financial advice. Only Jupiter Lend USDC can be used in
        Splashz today. {EARN_RISK}
      </p>

      <Sheet open={howRisk} onClose={() => setHowRisk(false)} title="How we rate risk">
        <ul className="flex flex-col gap-3">
          {RISK_ORDER.map((r) => (
            <li key={r} className="flex flex-col items-start gap-1.5">
              <TagChip tone={TONE[r]}>{RISK_LABEL[r]}</TagChip>
              <span className="text-[15px]">{RISK_MEANING[r]}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[14px] text-sub">{RISK_BASIS}</p>
        <p className="mt-2 text-[14px] font-semibold">{RISK_ALL_CAN_LOSE}</p>
        <PillButton size="lg" className="mt-5" onClick={() => setHowRisk(false)}>
          Got it
        </PillButton>
      </Sheet>
    </>
  );
}
