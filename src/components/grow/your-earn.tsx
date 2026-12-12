"use client";

import Link from "next/link";
import { CaretRight, CheckCircle, Compass, Plant } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { EarnActions, useEarn, usdc } from "@/components/grow/earn-flow";
import { MainnetChip, TagChip, TrustLine } from "@/components/grow/bits";
import { CountAmount, RateUnavailable } from "@/components/grow/rate-count";
import { formatBps } from "@/lib/earn";
import { formatRinggit, usdBaseToSen } from "@/lib/money";
import { EARN_BLOCK_TEXT, EARN_RISK, EARN_RISK_POINTS, EARN_SHARIAH_LABEL, asOfText, dailyEarnSen, rateDisplay } from "@/lib/yields";
import { BlueprintArt } from "@/components/blueprint/blueprint-art";

export function YourEarnScreen() {
  const state = useEarn();
  const { wallet, address, d, earn, live, position, rate } = state;
  const positionSen = rate ? usdBaseToSen(position, rate) : null;
  // Daily estimate in sen at today's rate, integer maths.
  const perDaySen = d && positionSen !== null ? dailyEarnSen(positionSen, d.vault.rateBps) : 0n;
  const rates = rateDisplay(d?.avg30dBps, d?.vault.rateBps);

  return (
    <>
      <GlassCard strong className="p-5">
        <div className="flex items-center gap-3">
          <Orb tone="green" size="md">
            <Plant size={20} weight="fill" />
          </Orb>
          <p className="flex-1 text-[17px] font-bold">USDC Earn</p>
          {live && d ? <TagChip tone="green">Live</TagChip> : d ? <MainnetChip /> : null}
        </div>

        {earn.loading ? (
          <div className="mt-4 h-12 w-40 animate-pulse rounded-xl" style={{ background: "var(--chip-neutral-bg)" }} />
        ) : !d ? (
          <RateUnavailable className="mt-4" onRetry={earn.reload} />
        ) : (
          <>
            <p className="mt-3 text-[15px] font-semibold text-green">
              {rates.big} a year{rates.isAverage ? ` · 30-day avg · today ${formatBps(d.vault.rateBps)}` : " · variable"}
            </p>
            <p className="text-[13px] text-sub">Via Jupiter Lend · stays in your wallet · {EARN_SHARIAH_LABEL}</p>
          </>
        )}

        <div className="mt-4 border-t border-line pt-4">
          {!address ? (
            <>
              <p className="text-[16px] font-bold">Sign in to see your Earn</p>
              <p className="mt-1 text-[14px] text-sub">Your position is read from your own wallet. Splashz never holds your money.</p>
              {/* For developers: this shows when the Privy app id env var isn't set on the deployment. */}
              {!wallet.configured ? <p className="mt-2 text-[13px] text-sub">{EARN_BLOCK_TEXT["no-signin"]}</p> : null}
            </>
          ) : position > 0n ? (
            <>
              <p className="text-[14px] text-sub">Your deposit</p>
              <p className="flex flex-wrap items-baseline gap-x-2">
                {positionSen !== null ? <CountAmount sen={positionSen} className="text-[40px] leading-tight" /> : <span className="amount text-[40px] leading-tight">{usdc(position)}</span>}
                <span className="text-[15px] font-semibold text-sub">{positionSen !== null ? `${usdc(position)} USDC` : "USDC"}</span>
              </p>
              {positionSen !== null ? (
                <p className="mt-1 text-[14px] font-semibold text-green">
                  {perDaySen > 0n ? `Earning about +${formatRinggit(perDaySen)} a day at today's rate` : "Earning less than RM 0.01 a day at today's rate"}
                </p>
              ) : null}
              {d?.earnedBase ? <p className="text-[13px] text-sub">+{usdc(d.earnedBase, 4)} USDC earned so far</p> : null}
            </>
          ) : (
            <>
              <BlueprintArt name="stablecoin-earn" width={88} className="mb-2" />
              <p className="text-[16px] font-bold">Nothing in Earn yet</p>
              <p className="mt-1 text-[14px] text-sub">
                {live ? "Add USDC from your wallet and it starts earning straight away. Withdraw any time." : "When Earn is on (mainnet), USDC you add shows here."}
              </p>
            </>
          )}
        </div>
      </GlassCard>

      <TrustLine />

      <EarnActions state={state} addLabel="Add" />

      <GlassCard className="p-4">
        <h2 className="text-[16px] font-bold">Good to know</h2>
        <ul className="mt-2 flex flex-col gap-2">
          {["Withdraw any time, no lock-up", "The rate moves with demand to borrow", ...EARN_RISK_POINTS.filter((r) => !r.startsWith("The rate"))].map((t) => (
            <li key={t} className="flex items-start gap-2.5 text-[14px]">
              <CheckCircle size={18} weight="bold" className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      </GlassCard>

      <GlassCard className="px-4">
        <Link href="/grow/explore" className="press flex min-h-16 items-center gap-3 py-3">
          <Orb tone="violet" size="md">
            <Compass size={20} weight="fill" />
          </Orb>
          <span className="flex-1">
            <span className="block text-[16px] font-bold">Explore Earn</span>
            <span className="block text-[13px] text-sub">Earn on USDC and Stake SOL</span>
          </span>
          <CaretRight size={16} className="text-sub" aria-hidden="true" />
        </Link>
      </GlassCard>

      <p data-rise className="px-1 text-[12px] leading-relaxed text-sub">
        {EARN_RISK} Rate: Jupiter Lend, variable{asOfText(d?.asOf)}.
      </p>
    </>
  );
}
