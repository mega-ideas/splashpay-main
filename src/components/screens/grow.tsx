"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAnimate, useReducedMotion } from "motion/react";
import { CaretRight, Info, Plant, Scales, Wallet } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { RiseIn } from "@/components/glass/rise";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { EarnActions, useEarn, usdc } from "@/components/grow/earn-flow";
import { MainnetChip, PayFromEarnCard, SoonChip, TrustLine } from "@/components/grow/bits";
import { CountAmount, CountRate, RateUnavailable } from "@/components/grow/rate-count";
import { formatBps } from "@/lib/earn";
import { formatRinggit, usdBaseToSen } from "@/lib/money";
import { EASE } from "@/lib/motion";
import { COMPARE_ONLY_COUNT, EARN_RISK, ESTIMATE_NOTE, exampleEstimateText, rateDisplay } from "@/lib/yields";

export function GrowScreen() {
  const params = useSearchParams();
  const state = useEarn();
  const { earn, d, live, position, rate } = state;
  const fromCafe = params.get("deposit") === "all";
  const [about, setAbout] = useState(false);
  const rates = rateDisplay(d?.avg30dBps, d?.vault.rateBps);
  const earnedSen = d?.earnedBase && rate ? usdBaseToSen(BigInt(d.earnedBase), rate) : 0n;
  const earnedLine = d?.earnedBase ? (earnedSen > 0n ? `+${formatRinggit(earnedSen)} earned` : `+${usdc(d.earnedBase, 4)} USDC earned`) : null;

  // One settle on the main card after a deposit lands. Off under reduced motion.
  const [cardRef, animate] = useAnimate<HTMLDivElement>();
  const reduce = useReducedMotion();
  function settle(kind: "deposit" | "withdraw") {
    if (kind !== "deposit" || reduce || !cardRef.current) return;
    animate(cardRef.current, { scale: [0.97, 1.01, 1] }, { duration: 0.6, ease: EASE.signature });
  }

  return (
    <RiseIn className="flex flex-col gap-4">
      <header data-rise className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[28px] font-bold tracking-tight">Grow</h1>
          {d && !live ? <MainnetChip /> : null}
        </div>
        <button type="button" onClick={() => setAbout(true)} aria-label="About Earn" className="glass press grid h-12 w-12 place-items-center rounded-full" style={{ borderRadius: 999 }}>
          <Info size={22} />
        </button>
      </header>

      <div data-rise>
        <div ref={cardRef}>
          <GlassCard rise={false} strong className="p-5">
            <div className="flex items-center gap-3">
              <Orb tone="green" size="md">
                <Plant size={20} weight="fill" />
              </Orb>
              <p className="flex-1 text-[15px] text-sub">{position > 0n ? "Earning now" : "Earn on USDC"}</p>
            </div>

            {earn.loading ? (
              <div className="mt-4 h-12 w-40 animate-pulse rounded-xl" style={{ background: "var(--chip-neutral-bg)" }} />
            ) : !d ? (
              <RateUnavailable className="mt-4" onRetry={earn.reload} />
            ) : position > 0n ? (
              <>
                {/* RM first; USDC small beside it. */}
                <p className="mt-3 flex flex-wrap items-baseline gap-x-2">
                  {rate ? <CountAmount sen={usdBaseToSen(position, rate)} className="text-[48px] leading-tight" /> : <span className="amount text-[48px] leading-tight">{usdc(position)}</span>}
                  <span className="text-[15px] font-semibold text-sub">{rate ? `${usdc(position)} USDC` : "USDC"}</span>
                </p>
                <p className="mt-1 text-[14px] font-semibold text-green">
                  {rates.big} a year{rates.isAverage ? " · 30-day avg" : ""}
                  {earnedLine ? ` · ${earnedLine}` : ""}
                </p>
                {rates.isAverage ? <p className="text-[13px] text-sub">Today {formatBps(d.vault.rateBps)} · variable, on Jupiter Lend</p> : null}
              </>
            ) : (
              <>
                <p className="mt-3 flex items-baseline gap-2">
                  <CountRate bps={d.avg30dBps ?? d.vault.rateBps} className="text-[48px] leading-tight" />
                  <span className="text-[14px] text-sub">a year{rates.isAverage ? " · 30-day avg" : " now"}</span>
                </p>
                <p className="text-[13px] text-sub">{rates.isAverage ? `${rates.small} · ` : ""}variable, on Jupiter Lend</p>
                <div className="mt-4 border-t border-line pt-3">
                  <p className="text-[15px] font-semibold text-green">{exampleEstimateText(d.vault.rateBps)}</p>
                  <p className="text-[12px] text-sub">{ESTIMATE_NOTE}</p>
                </div>
              </>
            )}
          </GlassCard>
        </div>
      </div>

      <TrustLine />

      <EarnActions state={state} prefillAll={fromCafe} onDone={settle} />

      <PayFromEarnCard />

      <GlassCard data-rise className="px-4 py-1">
        <Link href="/grow/earn" className="press flex min-h-16 items-center gap-3 py-3">
          <Orb tone="teal" size="md">
            <Wallet size={20} weight="fill" />
          </Orb>
          <span className="flex-1">
            <span className="block text-[16px] font-bold">Your Earn</span>
            <span className="block text-[13px] text-sub">Your position and what it&apos;s earning</span>
          </span>
          <CaretRight size={16} className="text-sub" aria-hidden="true" />
        </Link>
        <Link href="/grow/funds" className="press flex min-h-16 items-center gap-3 border-t border-line py-3">
          <Orb tone="blue" size="md">
            <Scales size={20} weight="fill" />
          </Orb>
          <span className="flex-1">
            <span className="block text-[16px] font-bold">Shariah funds</span>
            <span className="block text-[13px] text-sub">From a licensed fund manager · not open yet</span>
          </span>
          <CaretRight size={16} className="text-sub" aria-hidden="true" />
        </Link>
      </GlassCard>

      <div data-rise className="flex items-center justify-between px-1">
        <p className="text-[14px] font-semibold text-sub">Explore vaults · 30-day average</p>
        <Link href="/grow/explore" className="inline-flex min-h-11 items-center gap-1 text-[14px] font-semibold text-teal">
          See all <CaretRight size={14} weight="bold" aria-hidden="true" />
        </Link>
      </div>
      <GlassCard data-rise className="px-4 py-1">
        <Link href="/grow/jupiter-lend-usdc" className="press flex min-h-[68px] items-center gap-3 py-3">
          <Orb tone="green" size="md">
            <Plant size={20} weight="fill" />
          </Orb>
          <div className="flex-1">
            <p className="text-[16px] font-bold">Jupiter Lend USDC</p>
            <p className="text-[13px] text-sub">Variable rate · withdraw any time</p>
          </div>
          <div className="text-right">
            <p className={d ? "tabular text-[17px] font-bold" : "text-[14px] text-sub"}>{d ? rates.big : earn.loading ? "loading" : "unavailable"}</p>
            <p className="text-[11px] text-sub">{d ? rates.small : ""}</p>
          </div>
        </Link>
        <Link href="/grow/explore" className="press flex min-h-[60px] items-center gap-3 border-t border-line py-3">
          <Orb tone="violet" size="md">
            <Plant size={20} weight="fill" />
          </Orb>
          <span className="flex-1">
            <span className="block text-[15px] font-semibold">{COMPARE_ONLY_COUNT} more to compare</span>
            <SoonChip label="Deposits coming soon" className="mt-1 inline-block px-2 py-0.5 text-[11px]" />
          </span>
          <CaretRight size={16} className="text-sub" aria-hidden="true" />
        </Link>
      </GlassCard>

      <p data-rise className="px-1 text-[12px] leading-relaxed text-sub">
        {EARN_RISK} Rate: Jupiter Lend. 30-day average: DeFiLlama.
      </p>

      <Sheet open={about} onClose={() => setAbout(false)} title="About Earn">
        <ul className="flex flex-col gap-3 text-[15px]">
          <li>Your USDC goes into Jupiter Lend&apos;s USDC vault from your own wallet. You get vault shares back, in your name.</li>
          <li>The rate comes from borrowers paying interest, so it moves every day. Today: {d ? formatBps(d.vault.rateBps) : "–"} a year.</li>
          <li>
            <strong>Interest-based, not Shariah.</strong> For Shariah-compliant options, funds from a licensed fund manager are coming soon.
          </li>
          <li>Jupiter Lend is a smart-contract protocol. Contracts can fail, and withdrawals can wait if the vault is short of cash.</li>
          <li>Splash never holds your money. Every deposit and withdrawal is a transaction you sign.</li>
        </ul>
        <PillButton size="lg" className="mt-5" onClick={() => setAbout(false)}>
          Got it
        </PillButton>
      </Sheet>

    </RiseIn>
  );
}
