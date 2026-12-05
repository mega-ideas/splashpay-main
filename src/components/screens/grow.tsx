"use client";

import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { CaretRight, Info, Lightning, Plant, Scales, Wallet, WarningCircle } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { RiseIn } from "@/components/glass/rise";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { EarnActions, useEarn, usdc } from "@/components/grow/earn-flow";
import { formatBps } from "@/lib/earn";
import { formatUnits, usdBaseToSen } from "@/lib/money";
import { EARN_RISK } from "@/lib/yields";

function BreathingOrb() {
  const ref = useRef<HTMLDivElement>(null);
  // Ambient layer: a slow breath on the Earn orb. Off under reduced motion.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.to(ref.current, { scale: 1.05, duration: 2.6, ease: "sine.inOut", yoyo: true, repeat: -1 });
      });
      return () => mm.revert();
    },
    { scope: ref },
  );
  return (
    <div ref={ref}>
      <Orb tone="green" size="xl">
        <Plant size={40} weight="fill" />
      </Orb>
    </div>
  );
}

export function GrowScreen() {
  const params = useSearchParams();
  const state = useEarn();
  const { earn, d, live, position, rate } = state;
  const fromCafe = params.get("deposit") === "all";
  const [about, setAbout] = useState(false);

  return (
    <RiseIn className="flex flex-col gap-4">
      <header data-rise className="flex items-center justify-between pt-2">
        <h1 className="text-[28px] font-bold tracking-tight">Grow</h1>
        <button type="button" onClick={() => setAbout(true)} aria-label="About Earn" className="glass press grid h-12 w-12 place-items-center rounded-full" style={{ borderRadius: 999 }}>
          <Info size={22} />
        </button>
      </header>

      {d && !live ? (
        <GlassCard data-rise className="flex items-start gap-3 p-4" style={{ background: "var(--chip-gold-bg)" }}>
          <WarningCircle size={22} weight="fill" className="mt-0.5 shrink-0 text-gold" />
          <p className="text-[14px]">
            <strong>Mainnet only.</strong> {d.reason} The rates below are live from mainnet.
          </p>
        </GlassCard>
      ) : null}

      <GlassCard data-rise strong className="flex items-center gap-4 p-5">
        <div className="min-w-0 flex-1">
          <p className="text-[14px] text-sub">{position > 0n ? "Earning now" : "Earn on USDC"}</p>
          {earn.loading ? (
            <div className="my-2 h-12 w-40 animate-pulse rounded-xl" style={{ background: "var(--chip-neutral-bg)" }} />
          ) : (
            <p className="amount text-[48px] leading-tight">
              {position > 0n ? usdc(position) : d ? formatBps(d.vault.rateBps) : "–"}
            </p>
          )}
          <p className="text-[14px] font-semibold text-green">
            {position > 0n
              ? `${d?.earnedBase ? `+${usdc(d.earnedBase, 4)} USDC earned · ` : ""}${d ? formatBps(d.vault.rateBps) : ""} a year now`
              : "A year now, on Jupiter Lend. Withdraw any time."}
          </p>
          {position > 0n && rate ? <p className="text-[13px] text-sub">About RM {formatUnits(usdBaseToSen(position, rate), 2, 2)}</p> : null}
        </div>
        <BreathingOrb />
      </GlassCard>

      <EarnActions state={state} prefillAll={fromCafe} />

      <GlassCard data-rise className="flex items-center gap-3 p-4 opacity-80" aria-disabled="true">
        <Orb tone="gold" size="md">
          <Lightning size={20} weight="fill" />
        </Orb>
        <div className="flex-1">
          <p className="text-[16px] font-bold">Pay from Earn</p>
          <p className="text-[13px] text-sub">Your money earns until the second you pay</p>
        </div>
        <span className="rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
          Coming soon
        </span>
      </GlassCard>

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
            <p className="tabular text-[17px] font-bold">{d?.avg30dBps != null ? formatBps(d.avg30dBps) : d ? formatBps(d.vault.rateBps) : "–"}</p>
            <p className="text-[11px] text-sub">{d?.avg30dBps != null ? "30-day avg" : "now"}</p>
          </div>
        </Link>
        <div className="flex min-h-[60px] items-center gap-3 border-t border-line py-3 opacity-70">
          <Orb tone="violet" size="md">
            <Plant size={20} weight="fill" />
          </Orb>
          <p className="flex-1 text-[15px] font-semibold">More vaults</p>
          <span className="rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "var(--chip-neutral-bg)" }}>
            Coming soon
          </span>
        </div>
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
