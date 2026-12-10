"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAnimate, useReducedMotion } from "motion/react";
import { ArrowUpRight, CaretRight, Coins, Compass, Info, Lightning, Scales } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { RiseIn } from "@/components/glass/rise";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { TabHeader } from "@/components/shell/tab-header";
import { CoinBadge } from "@/components/market/coin-badge";
import { EarnActions, useEarn, usdc } from "@/components/grow/earn-flow";
import { Chip, MainnetChip, SoonChip, TrustLine } from "@/components/grow/bits";
import { CountAmount, CountRate, RateUnavailable } from "@/components/grow/rate-count";
import { DailyEarnings, useEarnedTodayBase } from "@/components/grow/daily-earnings";
import { StakePositionRow, stakeRateShort, useStake } from "@/components/grow/stake-flow";
import { rangeText, vaultCountText, vaultRateRange } from "@/components/grow/summary";
import { useJson } from "@/lib/client/hooks";
import { formatBps } from "@/lib/earn";
import { formatRinggit, usdBaseToSen } from "@/lib/money";
import { publicConfig } from "@/lib/config";
import { EASE } from "@/lib/motion";
import { EARN_RISK, EARN_SHARIAH_LABEL, ESTIMATE_NOTE, PAY_FROM_EARN, asOfText, JUPITER_LEND_USDC, exampleEstimateText, rateDisplay, type YieldsResponse } from "@/lib/yields";

/** "8 Dec" from when the server read the rate, or null. */
function shortDate(iso: string | undefined): string | null {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? null : new Date(t).toLocaleDateString("en-MY", { day: "numeric", month: "short" });
}

/**
 * The small pill under the hero total: today's estimate (ticking, at today's
 * variable rate) and what the Earn API reports as earned so far. There is no
 * daily history, so there's no "yesterday" figure.
 */
function EarnedPill({ positionBase, rateBps, earnedLine }: { positionBase: bigint; rateBps: number; earnedLine: string | null }) {
  const today = useEarnedTodayBase(positionBase, rateBps);
  return (
    <p className="mt-3 inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-[14px] px-3 py-1.5 text-[13px] font-semibold text-green" style={{ background: "var(--chip-green-bg)" }}>
      <span className="tabular">Today ≈ +{usdc(today, 4)} USDC</span>
      {earnedLine ? (
        <>
          <span className="h-3 w-px shrink-0 opacity-40" style={{ background: "currentColor" }} aria-hidden="true" />
          <span className="tabular">{earnedLine}</span>
        </>
      ) : null}
    </p>
  );
}

/** A soft pastel card in the Discover row: a link when it's real, "Coming soon" when it isn't. */
function DiscoverCard({ href, tone, icon, title, body, soon }: { href?: string; tone: "violet" | "teal" | "gold" | "blue"; icon: React.ReactNode; title: string; body: React.ReactNode; soon?: boolean }) {
  const style = { background: `color-mix(in srgb, var(--${tone}-text) 10%, var(--surface))` };
  const inner = (
    <>
      <span className="flex items-start justify-between gap-2">
        <Orb tone={tone} size="row">
          {icon}
        </Orb>
        {href ? <ArrowUpRight size={18} weight="bold" className="mt-0.5 shrink-0 text-sub" aria-hidden="true" /> : null}
      </span>
      <span className="block pt-5 text-[16px] font-bold leading-snug">{title}</span>
      <span className="mt-1 block text-[13px] leading-snug text-sub">{body}</span>
      {soon ? (
        <span className="mt-auto flex pt-3">
          <SoonChip />
        </span>
      ) : null}
    </>
  );
  const cls = "flex min-h-[168px] w-[164px] shrink-0 snap-start flex-col rounded-[var(--radius-card)] border border-line p-4";
  return href ? (
    <Link href={href} className={`press ${cls}`} style={style}>
      {inner}
    </Link>
  ) : (
    <div className={cls} style={style} aria-disabled="true">
      {inner}
    </div>
  );
}

export function GrowScreen() {
  const params = useSearchParams();
  const state = useEarn();
  const { earn, d, live, position, rate, images } = state;
  // The café's "Move today's USDC to Earn" and Zeke link here with ?deposit=all.
  const depositAll = params.get("deposit") === "all";
  const [about, setAbout] = useState(false);
  const yields = useJson<YieldsResponse>("/api/yields");
  const rates = rateDisplay(d?.avg30dBps, d?.vault.rateBps);
  const rateDay = shortDate(d?.asOf);
  const earnedSen = d?.earnedBase && rate ? usdBaseToSen(BigInt(d.earnedBase), rate) : 0n;
  // Only what the Earn API reports: no daily history, so no "yesterday" figure.
  const earnedLine = d?.earnedBase && BigInt(d.earnedBase) > 0n ? (earnedSen > 0n ? `+${formatRinggit(earnedSen)} earned so far` : `+${usdc(d.earnedBase, 4)} USDC earned so far`) : null;
  // Vault count is the real Explore list; the range only uses reported rates.
  const range = vaultRateRange(yields.data?.vaults ?? [], { slug: JUPITER_LEND_USDC, avgBps: d?.avg30dBps, todayBps: d?.vault.rateBps });
  const rangeLine = yields.loading || (earn.loading && !yields.data) ? "loading rates" : rangeText(range);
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

  return (
    <RiseIn className="flex flex-col gap-5">
      <TabHeader
        title="Earn"
        badge={d && !live ? <MainnetChip /> : null}
        actions={
          <button type="button" onClick={() => setAbout(true)} aria-label="About Earn" className="glass press grid h-11 w-11 place-items-center rounded-full" style={{ borderRadius: 999 }}>
            <Info size={20} />
          </button>
        }
      />

      {/* Hero: the total in Earn (or today's rate before a deposit), big and open on the page. */}
      <div data-rise>
        <div ref={cardRef} className="px-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[14px] font-medium text-sub">{position > 0n ? "Earn balance" : "Earn on USDC"}</p>
            <Chip>Jupiter Lend</Chip>
          </div>

          {earn.loading ? (
            <div aria-hidden="true">
              <div className="mt-2 h-[54px] w-48 animate-pulse rounded-2xl motion-reduce:animate-none" style={{ background: "var(--well-strong)" }} />
              <div className="mt-3 h-8 w-56 animate-pulse rounded-[14px] motion-reduce:animate-none" style={{ background: "var(--well-strong)" }} />
            </div>
          ) : !d ? (
            <GlassCard rise={false} className="mt-3 p-4">
              <RateUnavailable onRetry={earn.reload} />
            </GlassCard>
          ) : position > 0n ? (
            <>
              {/* RM first, US dollars (USDC) small beside it. */}
              <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
                {rate ? <CountAmount sen={usdBaseToSen(position, rate)} className="text-[56px] leading-[1.02]" /> : <span className="amount text-[56px] leading-[1.02]">{usdc(position)}</span>}
                <span className="text-[14px] font-semibold text-sub">{rate ? `≈ US$ ${usdc(position)}` : "USDC"}</span>
              </p>
              <EarnedPill positionBase={position} rateBps={d.vault.rateBps} earnedLine={earnedLine} />
              <p className="mt-3 text-[13px] text-sub">
                <span className="font-semibold text-green">{rates.big} a year</span>
                {rates.isAverage ? ` · 30-day avg · today ${formatBps(d.vault.rateBps)}` : ""} · variable, on Jupiter Lend{rateDay ? ` · ${rateDay}` : ""}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <Chip tone="warn">{EARN_SHARIAH_LABEL}</Chip>
              </div>
            </>
          ) : (
            <>
              <p className="mt-1 flex items-baseline gap-2">
                <CountRate bps={d.avg30dBps ?? d.vault.rateBps} className="text-[56px] leading-[1.02]" />
                <span className="text-[14px] text-sub">a year{rates.isAverage ? " · 30-day avg" : " now"}</span>
              </p>
              <p className="mt-1 text-[13px] text-sub">
                {rates.isAverage ? `${rates.small} · ` : ""}variable, on Jupiter Lend{rateDay ? ` · ${rateDay}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Chip tone="ok">{exampleEstimateText(d.vault.rateBps)}</Chip>
                <Chip tone="warn">{EARN_SHARIAH_LABEL}</Chip>
              </div>
              <p className="mt-2 text-[12px] text-sub">{ESTIMATE_NOTE}</p>
            </>
          )}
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

      <section data-rise aria-labelledby="grow-discover">
        <h2 id="grow-discover" className="mb-2.5 px-1 text-[17px] font-bold">
          Discover
        </h2>
        <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1">
          <DiscoverCard
            href="/grow/explore"
            tone="violet"
            icon={<Compass size={20} weight="fill" />}
            title="Earn on stablecoins"
            body={
              <>
                {vaultCountText()} · {rangeLine}
              </>
            }
          />
          {/* Stake SOL as JupSOL (D50): live behind NEXT_PUBLIC_STAKE_SOL_ENABLED, else Coming soon. */}
          {publicConfig.stakeSol ? (
            <DiscoverCard href="/grow/stake" tone="teal" icon={<Coins size={20} weight="fill" />} title="Stake SOL" body={stakeRate ? `Earn on SOL as JupSOL · ${stakeRate}` : "Earn on SOL as JupSOL"} />
          ) : (
            <DiscoverCard tone="teal" icon={<Coins size={20} weight="fill" />} title="Stake SOL" body="Earn on SOL as JupSOL" soon />
          )}
          {/* Pay from Earn (D52) isn't built yet: the same title and line as everywhere. */}
          <DiscoverCard tone="gold" icon={<Lightning size={20} weight="fill" />} title={PAY_FROM_EARN.title} body={PAY_FROM_EARN.body} soon />
          <DiscoverCard href="/grow/funds" tone="blue" icon={<Scales size={20} weight="fill" />} title="Shariah funds" body="From a licensed fund manager · not open yet" />
        </div>
      </section>

      <section data-rise aria-labelledby="grow-vaults">
        <h2 id="grow-vaults" className="px-1 text-[17px] font-bold">
          Vaults
        </h2>
        <p className="mb-2.5 mt-0.5 px-1 text-[13px] text-sub">Compare vaults by risk before you put any money in. Your money stays in your wallet.</p>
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
          Explore vaults
        </PillLink>
      </section>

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
