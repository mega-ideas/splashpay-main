"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAnimate, useReducedMotion } from "motion/react";
import { CaretRight, Info } from "@/components/icons";
import { Amount } from "@/components/glass/amount";
import { GlassCard } from "@/components/glass/glass-card";
import { RiseIn } from "@/components/glass/rise";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { TabHeader } from "@/components/shell/tab-header";
import { PrismTile, SectionHead, type TileTone } from "@/components/prism/tiles";
import { BLUEPRINT_ART } from "@/lib/blueprint-assets";
import Image from "next/image";
import { CoinBadge } from "@/components/market/coin-badge";
import { EarnActions, useEarn, usdc } from "@/components/grow/earn-flow";
import { Chip, MainnetChip, TrustLine } from "@/components/grow/bits";
import { RateUnavailable } from "@/components/grow/rate-count";
import { DailyEarnings, useEarnedTodayBase } from "@/components/grow/daily-earnings";
import { StakePositionRow, stakeRateShort, useStake } from "@/components/grow/stake-flow";
import { formatBps } from "@/lib/earn";
import { formatRinggit, usdBaseToSen } from "@/lib/money";
import { publicConfig } from "@/lib/config";
import { EASE } from "@/lib/motion";
import { EARN_RISK, EARN_SHARIAH_LABEL, EXAMPLE_PRINCIPAL_SEN, asOfText, dailyEarnSen, rateDisplay } from "@/lib/yields";

/** "8 Dec" from when the server read the rate, or null. */
function shortDate(iso: string | undefined): string | null {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? null : new Date(t).toLocaleDateString("en-MY", { day: "numeric", month: "short" });
}

/**
 * Under the hero balance: what Earn made since midnight, in ringgit (ticking,
 * an estimate at today's variable rate), and what the Earn API reports as
 * earned so far. There is no daily history, so there's no "yesterday" figure.
 */
function EarnedToday({ positionBase, rateBps, rate, earnedLine }: { positionBase: bigint; rateBps: number; rate: bigint | null; earnedLine: string | null }) {
  const today = useEarnedTodayBase(positionBase, rateBps);
  const todayText = rate ? `+${formatRinggit(usdBaseToSen(today, rate))}` : `+${usdc(today, 4)} USDC`;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[14px] font-semibold text-green">
      <span className="tabular">Earned today {todayText}</span>
      {earnedLine ? (
        <>
          <span className="h-3 w-px shrink-0 opacity-40" style={{ background: "currentColor" }} aria-hidden="true" />
          <span className="tabular">{earnedLine}</span>
        </>
      ) : null}
    </p>
  );
}

/** "RM 1,000 would earn about RM 0.12 a day at today's rate": from the 30-day average when there is one, rounded down. */
function exampleDayText(bps: number): string {
  const whole = (EXAMPLE_PRINCIPAL_SEN / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `RM ${whole} would earn about ${formatRinggit(dailyEarnSen(EXAMPLE_PRINCIPAL_SEN, bps))} a day at today's rate`;
}

export function GrowScreen() {
  const params = useSearchParams();
  const state = useEarn();
  const { earn, d, live, position, rate, images } = state;
  // The café's "Move today's USDC to Earn" and Zeke link here with ?deposit=all.
  const depositAll = params.get("deposit") === "all";
  const [about, setAbout] = useState(false);
  const rates = rateDisplay(d?.avg30dBps, d?.vault.rateBps);
  const rateDay = shortDate(d?.asOf);
  const earnedSen = d?.earnedBase && rate ? usdBaseToSen(BigInt(d.earnedBase), rate) : 0n;
  // Only what the Earn API reports: no daily history, so no "yesterday" figure.
  const earnedLine = d?.earnedBase && BigInt(d.earnedBase) > 0n ? (earnedSen > 0n ? `+${formatRinggit(earnedSen)} earned so far` : `+${usdc(d.earnedBase, 4)} USDC earned so far`) : null;
  // Stake SOL (D50): a JupSOL row under "Your vaults" when the wallet holds some.
  const staked = useStake();
  const hasEarn = position > 0n && Boolean(d);
  const hasStake = staked.jupsol > 0n;
  const stakeRate = stakeRateShort(staked.d);

  // One settle on the hero after a deposit lands. Off under reduced motion.
  const [cardRef, animate] = useAnimate<HTMLDivElement>();
  const reduce = useReducedMotion();
  function settle(kind: "deposit" | "withdraw") {
    if (kind !== "deposit" || reduce || !cardRef.current) return;
    animate(cardRef.current, { scale: [0.97, 1.01, 1] }, { duration: 0.6, ease: EASE.signature });
  }

  const strategies: Array<{ href: string; kicker: string; title: string; body: string; art: "earn" | "swap" | "spot" | "savings"; tone: TileTone }> = [
    { href: "/grow/explore", kicker: "Yield", title: "Earn on USDC", body: "Jupiter Lend, variable", art: "earn", tone: "lime" },
    { href: "/trade", kicker: "Exchange", title: "Spot coins", body: "Live prices", art: "spot", tone: "peach" },
    { href: "/grow/jupiter-lend-usdc", kicker: "Vaults", title: "Where it goes", body: "Read the risks first", art: "savings", tone: "violet" },
    // Stake SOL is behind D50's flag; without it the grid is a row of three.
    ...(publicConfig.stakeSol
      ? ([
          {
            href: "/grow/stake",
            kicker: "Staking",
            title: "Stake SOL",
            // Every rate in the app says "variable" (CLAUDE.md), and
            // stakeRateShort already ends that way - "5.19% a year,
            // variable" - so this takes it as it comes. It used to add the
            // same words again, and the tile read "a year, variable a year,
            // variable". Without a rate there is no figure to qualify, so
            // the body just names the thing.
            body: stakeRate ?? "As JupSOL",
            art: "swap",
            tone: "mint",
          },
        ] as const)
      : []),
    // Save & Win is a prototype behind its own flag: the strategy paper only
    // allows a labelled no-money version until the legal position is settled.
    // Off means no tile at all, so nobody taps into a dead end.
    ...(publicConfig.saveWin
      ? ([
          {
            href: "/grow/save-win",
            kicker: "Prototype",
            title: "Save & Win",
            body: "Yield for all, a prize for a few",
            art: "savings",
            tone: "blue",
          },
        ] as const)
      : []),
  ];

  return (
    <RiseIn className="flex flex-col gap-5">
      {/* The mainnet chip used to sit beside the title. With Activity and Zeke
          now standing at the right of every header (15 Dec), a title, a wide
          chip and three circles no longer fit 375 px, and "Earn" was being
          truncated to "E..". The chip reads better on its own line anyway. */}
      <TabHeader
        title="Earn"
        actions={
          <button type="button" onClick={() => setAbout(true)} aria-label="About Earn" className="glass press grid h-11 w-11 place-items-center rounded-full" style={{ borderRadius: 999 }}>
            <Info size={20} />
          </button>
        }
      />

      {d && !live ? (
        <div data-rise className="-mt-1 px-0.5">
          <MainnetChip />
        </div>
      ) : null}

      {/* The header above already says Earn. This used to add an eyebrow
          ("Your investment space") and a second, larger title ("Money with
          purpose.") on top of it: three stacked lines of mood before any
          money, on a tab somebody opens to check a number. What is left is
          the one line that answers the question a first-time holder actually
          has, which is what this tab even is. */}
      <div data-rise className="px-0.5">
        <p className="text-[14.5px] text-sub">Lending and savings over the money in your own wallet.</p>
      </div>

      {/* Hero (round 1): your money leads. With a position: "Your Earn", the balance big,
          what it earned today, then one small rate line. Before a deposit: a plain ask
          with a one-day example. The percentage is never the largest text. */}
      <div data-rise>
        <div ref={cardRef} className="prism-hero">
          <div className="flex items-center justify-between gap-2">
            <p className={position > 0n ? "text-[14px] font-medium text-sub" : "text-[22px] font-bold tracking-tight"}>{position > 0n ? "Your Earn" : "Put your USDC to work"}</p>
            <Chip>Jupiter Lend</Chip>
          </div>

          {earn.loading ? (
            <div aria-hidden="true">
              <div className="mt-2 h-[52px] w-48 animate-pulse rounded-2xl motion-reduce:animate-none" style={{ background: "var(--well-strong)" }} />
              <div className="mt-3 h-5 w-56 animate-pulse rounded-[14px] motion-reduce:animate-none" style={{ background: "var(--well-strong)" }} />
            </div>
          ) : !d ? (
            <GlassCard rise={false} className="mt-3 p-4">
              <RateUnavailable onRetry={earn.reload} />
            </GlassCard>
          ) : position > 0n ? (
            <>
              {/* RM first, US dollars (USDC) small beside it. */}
              <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
                {rate ? <Amount sen={usdBaseToSen(position, rate)} countUp className="text-[52px] leading-[1.05]" /> : <span className="amount text-[52px] leading-[1.05]">{usdc(position)}</span>}
                <span className="text-[14px] font-semibold text-sub">{rate ? `≈ US$ ${usdc(position)}` : "USDC"}</span>
              </p>
              <EarnedToday positionBase={position} rateBps={d.vault.rateBps} rate={rate} earnedLine={earnedLine} />
            </>
          ) : (
            <p className="mt-2 max-w-[64%] text-[15px] leading-snug">{exampleDayText(d.avg30dBps ?? d.vault.rateBps)}</p>
          )}

          {d ? (
            <>
              <p className="mt-2 max-w-[64%] text-[13px] text-sub">
                {rates.big} a year · {rates.isAverage ? "30-day average" : "today's rate"} · variable · Jupiter Lend{rateDay ? ` · ${rateDay}` : ""}
              </p>
              <div className="mt-2.5 flex max-w-[64%] flex-wrap gap-1.5">
                <Chip tone="warn">{EARN_SHARIAH_LABEL}</Chip>
              </div>
            </>
          ) : null}
          {/* Decorative: every figure above is already written out. */}
          <span className="art-bleed" aria-hidden="true">
            <Image src={BLUEPRINT_ART.earn.src} alt="" width={BLUEPRINT_ART.earn.w} height={BLUEPRINT_ART.earn.h} className="hero-art" />
          </span>
        </div>
      </div>

      {position > 0n && d ? <DailyEarnings positionBase={position} rateBps={d.vault.rateBps} myrPerUsdc={rate} asOf={d.asOf} /> : null}

      <div className="flex flex-col gap-4">
        <TrustLine />
        <EarnActions state={state} prefillAll={depositAll} onDone={settle} />
      </div>

      {hasEarn || hasStake ? (
        <section data-rise aria-labelledby="grow-yours">
          <h2 id="grow-yours" className="mb-2 px-1 text-[17px] font-bold">
            Your vaults
          </h2>
          <GlassCard rise={false} className="px-4">
            {hasEarn && d ? (
              <Link href="/grow/earn" className="press flex min-h-[72px] items-center gap-3 py-3">
                <CoinBadge symbol="USDC" image={images.USDC ?? null} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-bold">Jupiter Lend USDC</span>
                  <span className="tabular block text-[13px] text-sub">{usdc(position)} USDC</span>
                </span>
                <span className="text-right">
                  <span className="tabular block text-[20px] font-bold leading-tight text-green">{formatBps(d.vault.rateBps)}</span>
                  <span className="block text-[11.5px] text-sub">
                    <span>now</span> · variable
                  </span>
                </span>
                <CaretRight size={16} className="shrink-0 text-sub" aria-hidden="true" />
              </Link>
            ) : null}
            {hasStake ? (
              <div className={hasEarn ? "border-t border-line" : undefined}>
                <StakePositionRow state={staked} />
              </div>
            ) : null}
          </GlassCard>
        </section>
      ) : null}

      {/* "Find your strategy": the reference's 2x2, every tile opening a
          screen that exists today. There is no ETF tile and no Shariah fund
          tile - neither product is real, and a tile is a promise. */}
      <section data-rise aria-labelledby="grow-strategy" className="flex flex-col gap-2.5">
        <SectionHead id="grow-strategy" title="Find your strategy" />
        <div className="grid grid-cols-2 gap-2.5">
          {strategies.map((t, i) => (
            <PrismTile key={t.href} n={i + 1} {...t} />
          ))}
        </div>
      </section>

      <section data-rise aria-labelledby="grow-vaults">
        <h2 id="grow-vaults" className="px-1 text-[17px] font-bold">
          Vaults
        </h2>
        <p className="mb-2.5 mt-0.5 px-1 text-[13px] text-sub">Read the risks before you put any money in. Your money stays in your wallet.</p>
        <GlassCard rise={false} className="px-4">
          <Link href="/grow/jupiter-lend-usdc" className="press flex min-h-[76px] items-center gap-3 py-3.5">
            <CoinBadge symbol="USDC" image={images.USDC ?? null} size={44} />
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-bold">Jupiter Lend USDC</span>
              <span className="block text-[12px] leading-snug text-sub">
                {d ? `${rates.isAverage ? "30-day avg · " : ""}variable · Jupiter Lend${rateDay ? `, ${rateDay}` : ""}` : "Available in Splashz now · withdraw any time"}
              </span>
            </span>
            <span className="shrink-0 text-right">
              {d ? (
                <>
                  <span className="tabular block text-[20px] font-bold leading-tight text-green">{rates.big}</span>
                  <span className="block text-[11.5px] text-sub">{rates.small}</span>
                </>
              ) : (
                <span className="block text-[14px] text-sub">{earn.loading ? "loading" : "unavailable"}</span>
              )}
            </span>
            <CaretRight size={16} className="shrink-0 text-sub" aria-hidden="true" />
          </Link>
        </GlassCard>
        <PillLink href="/grow/explore" variant="secondary" size="lg" className="mt-3 w-full">
          Explore Earn
        </PillLink>
      </section>

      {/* The About sheet is the one-screen answer; this is the long one. It
          sits outside the sheet because someone deciding whether to deposit
          should not have to open a dialog to read the risks. */}
      <GlassCard data-rise className="px-4">
        <Link href="/grow/how" className="press flex min-h-14 items-center gap-3 py-2 text-left">
          <Info size={20} className="shrink-0 text-teal" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-semibold">How Earn works</span>
          <CaretRight size={16} className="shrink-0 text-sub" aria-hidden="true" />
        </Link>
      </GlassCard>

      <div data-rise className="flex flex-col gap-1.5 px-1">
        <p className="text-[12px] leading-relaxed text-sub">
          {EARN_RISK} Rate: Jupiter Lend{asOfText(d?.asOf)}. 30-day average: DeFiLlama.
        </p>
        <p className="text-[12px] text-sub">Price data by CoinGecko</p>
      </div>

      <Sheet open={about} onClose={() => setAbout(false)} title="About Earn">
        <ul className="flex flex-col gap-3 text-[15px]">
          <li>Your USDC goes into Jupiter Lend&apos;s USDC vault from your own wallet. You get vault shares back, in your name.</li>
          <li>The rate comes from borrowers paying interest, so it moves every day. Today: {d ? formatBps(d.vault.rateBps) : "–"} a year.</li>
          <li>
            <strong>{EARN_SHARIAH_LABEL}.</strong> Splashz offers no Shariah-compliant Earn option today.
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
