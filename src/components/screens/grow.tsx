"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAnimate, useReducedMotion } from "motion/react";
import { CaretRight, Compass, Info, Plant, Scales } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { RiseIn } from "@/components/glass/rise";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { TabHeader } from "@/components/shell/tab-header";
import { EarnActions, useEarn, usdc } from "@/components/grow/earn-flow";
import { Chip, MainnetChip, PayFromEarnCard, TrustLine } from "@/components/grow/bits";
import { CountAmount, CountRate, RateUnavailable } from "@/components/grow/rate-count";
import { DailyEarnings } from "@/components/grow/daily-earnings";
import { rangeText, vaultCountText, vaultRateRange } from "@/components/grow/summary";
import { useJson } from "@/lib/client/hooks";
import { formatBps } from "@/lib/earn";
import { formatRinggit, usdBaseToSen } from "@/lib/money";
import { EASE } from "@/lib/motion";
import { EARN_RISK, EARN_SHARIAH_LABEL, ESTIMATE_NOTE, JUPITER_LEND_USDC, exampleEstimateText, rateDisplay, type YieldsResponse } from "@/lib/yields";

/** ", 6 Dec 2026, 10:21 am" from the server's read time, or nothing if it didn't say. */
function asOfText(iso: string | undefined) {
  const t = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(t)) return "";
  return `, ${new Date(t).toLocaleString("en-MY", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}`;
}

export function GrowScreen() {
  const params = useSearchParams();
  const state = useEarn();
  const { earn, d, live, position, rate } = state;
  // The café's "Move today's USDC to Earn" and Zeke link here with ?deposit=all.
  const depositAll = params.get("deposit") === "all";
  const [about, setAbout] = useState(false);
  const yields = useJson<YieldsResponse>("/api/yields");
  const rates = rateDisplay(d?.avg30dBps, d?.vault.rateBps);
  const earnedSen = d?.earnedBase && rate ? usdBaseToSen(BigInt(d.earnedBase), rate) : 0n;
  // Only what the Earn API reports: no daily history, so no "yesterday" figure.
  const earnedLine = d?.earnedBase && BigInt(d.earnedBase) > 0n ? (earnedSen > 0n ? `+${formatRinggit(earnedSen)} earned so far` : `+${usdc(d.earnedBase, 4)} USDC earned so far`) : null;
  // Vault count is the real Explore list; the range only uses reported rates.
  const range = vaultRateRange(yields.data?.vaults ?? [], { slug: JUPITER_LEND_USDC, avgBps: d?.avg30dBps, todayBps: d?.vault.rateBps });
  const rangeLine = yields.loading || (earn.loading && !yields.data) ? "loading rates" : rangeText(range);

  // One settle on the main card after a deposit lands. Off under reduced motion.
  const [cardRef, animate] = useAnimate<HTMLDivElement>();
  const reduce = useReducedMotion();
  function settle(kind: "deposit" | "withdraw") {
    if (kind !== "deposit" || reduce || !cardRef.current) return;
    animate(cardRef.current, { scale: [0.97, 1.01, 1] }, { duration: 0.6, ease: EASE.signature });
  }

  return (
    <RiseIn className="flex flex-col gap-4">
      <TabHeader
        title="Grow"
        badge={d && !live ? <MainnetChip /> : null}
        actions={
          <button type="button" onClick={() => setAbout(true)} aria-label="About Earn" className="glass press grid h-11 w-11 place-items-center rounded-full" style={{ borderRadius: 999 }}>
            <Info size={20} />
          </button>
        }
      />

      <div data-rise>
        <div ref={cardRef}>
          <GlassCard rise={false} className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[14px] font-medium text-sub">{position > 0n ? "Grow balance" : "Earn on USDC"}</p>
              <Chip>Jupiter Lend</Chip>
            </div>

            {earn.loading ? (
              <div className="mt-3 h-12 w-40 animate-pulse rounded-xl" style={{ background: "var(--well-strong)" }} />
            ) : !d ? (
              <RateUnavailable className="mt-4" onRetry={earn.reload} />
            ) : position > 0n ? (
              <>
                {/* The total in Earn: RM first, US dollars (USDC) small beside it. */}
                <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
                  {rate ? <CountAmount sen={usdBaseToSen(position, rate)} className="text-[52px] leading-[1.05]" /> : <span className="amount text-[52px] leading-[1.05]">{usdc(position)}</span>}
                  <span className="text-[14px] font-semibold text-sub">{rate ? `≈ US$ ${usdc(position)}` : "USDC"}</span>
                </p>
                {earnedLine ? <p className="mt-1.5 text-[13px] font-semibold text-green">{earnedLine}</p> : null}
                <p className="mt-1 text-[13px] text-sub">
                  {rates.big} a year{rates.isAverage ? ` · 30-day avg · today ${formatBps(d.vault.rateBps)}` : ""} · variable, on Jupiter Lend
                </p>
                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  <Chip tone="warn">{EARN_SHARIAH_LABEL}</Chip>
                </div>
              </>
            ) : (
              <>
                <p className="mt-1 flex items-baseline gap-2">
                  <CountRate bps={d.avg30dBps ?? d.vault.rateBps} className="text-[52px] leading-[1.05]" />
                  <span className="text-[14px] text-sub">a year{rates.isAverage ? " · 30-day avg" : " now"}</span>
                </p>
                <p className="mt-1 text-[13px] text-sub">{rates.isAverage ? `${rates.small} · ` : ""}variable, on Jupiter Lend</p>
                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  <Chip tone="ok">{exampleEstimateText(d.vault.rateBps)}</Chip>
                  <Chip tone="warn">{EARN_SHARIAH_LABEL}</Chip>
                </div>
                <p className="mt-2 text-[12px] text-sub">{ESTIMATE_NOTE}</p>
              </>
            )}
          </GlassCard>
        </div>
      </div>

      {position > 0n && d ? <DailyEarnings positionBase={position} rateBps={d.vault.rateBps} myrPerUsdc={rate} asOf={d.asOf} /> : null}

      <TrustLine />

      <EarnActions state={state} prefillAll={depositAll} onDone={settle} />

      {position > 0n && d ? (
        <section data-rise aria-labelledby="grow-yours">
          <h2 id="grow-yours" className="mb-2 px-1 text-[14px] font-semibold text-sub">
            Your vaults
          </h2>
          <GlassCard rise={false} className="px-4">
            <Link href="/grow/earn" className="press flex min-h-[68px] items-center gap-3 py-3">
              <Orb tone="green" size="md">
                <span className="text-[11px] font-bold">USDC</span>
              </Orb>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold">Jupiter Lend USDC</span>
                <span className="tabular block text-[13px] text-sub">{usdc(position)} USDC</span>
              </span>
              <span className="text-right">
                <span className="tabular block text-[17px] font-bold text-green">{formatBps(d.vault.rateBps)}</span>
                <span className="block text-[11px] text-sub">now</span>
              </span>
              <CaretRight size={16} className="shrink-0 text-sub" aria-hidden="true" />
            </Link>
          </GlassCard>
        </section>
      ) : null}

      <GlassCard data-rise className="p-4">
        <div className="flex items-center gap-3">
          <Orb tone="violet" size="md">
            <Compass size={20} weight="fill" />
          </Orb>
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-bold">Earn on stablecoins</h2>
            <p className="text-[13px] text-sub">
              {vaultCountText()} · {rangeLine}
            </p>
          </div>
        </div>
        <p className="mt-3 text-[14px]">Compare vaults by risk before you put any money in. Your money stays in your wallet.</p>
        <Link href="/grow/jupiter-lend-usdc" className="press mt-2 flex min-h-[68px] items-center gap-3 border-t border-line py-3">
          <Orb tone="green" size="md">
            <Plant size={20} weight="fill" />
          </Orb>
          <div className="flex-1">
            <p className="text-[16px] font-bold">Jupiter Lend USDC</p>
            <p className="text-[13px] text-sub">Available in Splashz now · withdraw any time</p>
          </div>
          <div className="text-right">
            <p className={d ? "tabular text-[17px] font-bold" : "text-[14px] text-sub"}>{d ? rates.big : earn.loading ? "loading" : "unavailable"}</p>
            <p className="text-[11px] text-sub">{d ? rates.small : ""}</p>
          </div>
        </Link>
        <PillLink href="/grow/explore" variant="secondary" size="lg" className="mt-1 w-full">
          Explore vaults
        </PillLink>
      </GlassCard>

      <PayFromEarnCard />

      <GlassCard data-rise className="px-4 py-1">
        <Link href="/grow/funds" className="press flex min-h-16 items-center gap-3 py-3">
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

      <p data-rise className="px-1 text-[12px] leading-relaxed text-sub">
        {EARN_RISK} Rate: Jupiter Lend{asOfText(d?.asOf)}. 30-day average: DeFiLlama.
      </p>

      <Sheet open={about} onClose={() => setAbout(false)} title="About Earn">
        <ul className="flex flex-col gap-3 text-[15px]">
          <li>Your USDC goes into Jupiter Lend&apos;s USDC vault from your own wallet. You get vault shares back, in your name.</li>
          <li>The rate comes from borrowers paying interest, so it moves every day. Today: {d ? formatBps(d.vault.rateBps) : "–"} a year.</li>
          <li>
            <strong>{EARN_SHARIAH_LABEL}.</strong> For Shariah-compliant options, funds from a licensed fund manager are coming soon.
          </li>
          <li>Jupiter Lend is a smart-contract protocol. Contracts can fail, and withdrawals can wait if the vault is short of cash.</li>
          <li>Splashz never holds your money. Every deposit and withdrawal is a transaction you sign.</li>
        </ul>
        <PillButton size="lg" className="mt-5" onClick={() => setAbout(false)}>
          Got it
        </PillButton>
      </Sheet>

    </RiseIn>
  );
}
