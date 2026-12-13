"use client";

import { useState } from "react";
import Link from "next/link";
import { Bank, CaretRight, Coins, Info, Plant } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { TagChip } from "@/components/grow/bits";
import { EarnMore } from "@/components/grow/earn-more";
import { stakeRateShort, useStake } from "@/components/grow/stake-flow";
import { useJson } from "@/lib/client/hooks";
import { publicConfig } from "@/lib/config";
import { cn } from "@/lib/cn";
import type { EarnResponse } from "@/components/grow/earn-flow";
import { EARN_RISK, EARN_SHARIAH_LABEL, JUPITER_LEND_USDC, RISK_ALL_CAN_LOSE, RISK_BASIS, RISK_LABEL, RISK_MEANING, RISK_ORDER, rateDisplay, vaultBySlug } from "@/lib/yields";

// Explore Earn (round 1, 11 Dec 2026): only what Splashz can do today. Earn on
// USDC (Jupiter Lend) and Stake SOL as JupSOL (D50), each a real screen with
// a live, variable rate. Compare-only vaults from other protocols were cut:
// nothing here says "Coming soon".

const TONE = { lower: "green", medium: "gold", higher: "red" } as const;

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

export function ExploreScreen() {
  const earn = useJson<EarnResponse>("/api/earn");
  const staked = useStake();
  const [howRisk, setHowRisk] = useState(false);
  const jl = vaultBySlug(JUPITER_LEND_USDC)!;
  const stakeRate = stakeRateShort(staked.d);

  return (
    <>
      <p data-rise className="px-1 text-[14px] text-sub">
        Two ways to earn, both from your own wallet. Rates are variable and change every day.
      </p>

      <section data-rise aria-label="Available in Splashz now">
        <p className="mb-2 px-1 text-[14px] font-semibold text-sub">Available in Splashz now</p>
        <GlassCard rise={false} strong className="px-4">
          <Link href={`/grow/${jl.slug}`} className="press flex min-h-[72px] items-center gap-3 py-3">
            <Orb tone="green" size="md">
              <Plant size={20} weight="fill" />
            </Orb>
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-bold">Earn on USDC</span>
              <span className="block text-[13px] text-sub">{jl.protocol} · lending · withdraw any time</span>
              <span className="mt-1 inline-block">
                <TagChip tone={TONE[jl.risk]}>{RISK_LABEL[jl.risk]}</TagChip>
              </span>
            </span>
            <RateCell avgBps={earn.data?.avg30dBps ?? null} todayBps={earn.data?.vault.rateBps ?? null} loading={earn.loading && !earn.data} />
            <CaretRight size={16} className="shrink-0 text-sub" aria-hidden="true" />
          </Link>
          {publicConfig.stakeSol ? (
            <Link href="/grow/stake" className="press flex min-h-[72px] items-center gap-3 border-t border-line py-3">
              <Orb tone="teal" size="md">
                <Coins size={20} weight="fill" />
              </Orb>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold">Stake SOL</span>
                <span className="block text-[13px] text-sub">Earn on SOL as JupSOL · unstake any time</span>
                <span className="mt-1 inline-block">
                  <TagChip tone="green">{RISK_LABEL.lower}</TagChip>
                </span>
              </span>
              <span className="text-right">
                <span className={cn("tabular block text-[17px] font-bold", !stakeRate && "text-[14px] text-sub")}>{stakeRate ? stakeRate.split(" ")[0] : staked.stake.loading ? "–" : "unavailable"}</span>
                <span className="block text-[11px] text-sub">{stakeRate ? "30-day avg · variable" : staked.stake.loading ? "loading" : "no rate yet"}</span>
              </span>
              <CaretRight size={16} className="shrink-0 text-sub" aria-hidden="true" />
            </Link>
          ) : null}
        </GlassCard>
      </section>

      {/* Earn more (13 Dec): the same coin priced at every comparable place on
          Solana, with "Move here" only where Splashz has a signed flow. */}
      <EarnMore />

      {/* Funds (14 Dec): real tokenized bond funds on Solana, and the plain
          fact that no Shariah fund is among them. A link out, never a buy -
          Splashz is not a dealer in securities. */}
      <GlassCard data-rise className="px-4">
        <Link href="/grow/funds" className="press flex min-h-16 w-full items-center gap-3 py-3 text-left">
          <Orb tone="blue" size="md">
            <Bank size={20} weight="fill" />
          </Orb>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">Funds that hold bonds</span>
            <span className="mt-0.5 block text-[12.5px] text-sub">Tokenized on Solana · you buy at the issuer, not here</span>
          </span>
          <CaretRight size={16} className="shrink-0 text-sub" aria-hidden="true" />
        </Link>
      </GlassCard>

      <GlassCard data-rise className="px-4">
        <button type="button" onClick={() => setHowRisk(true)} className="press flex min-h-14 w-full items-center gap-3 py-2 text-left">
          <Info size={20} className="shrink-0 text-teal" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-semibold">How we rate risk</span>
          <CaretRight size={16} className="shrink-0 text-sub" aria-hidden="true" />
        </button>
      </GlassCard>

      <p data-rise className="px-1 text-[12px] leading-relaxed text-sub">
        {EARN_SHARIAH_LABEL}. The USDC rate is from Jupiter Lend, the SOL rate from the JupSOL stake pool. Not financial advice. {EARN_RISK}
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
