"use client";

import Link from "next/link";
import { useState } from "react";
import { Plant } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillLink } from "@/components/glass/pill-button";
import { EarnActions, useEarn, usdc } from "@/components/grow/earn-flow";
import { MainnetChip, RiskCard, TagChip, TrustLine } from "@/components/grow/bits";
import { CountRate, RateUnavailable } from "@/components/grow/rate-count";
import { EARN_RISK, RISK_LABEL, asOfText, compactUsd, rateDisplay, vaultBySlug, type VaultInfo } from "@/lib/yields";

const RISK_TONE = { lower: "green", medium: "gold", higher: "red" } as const;

function Facts({ items }: { items: Array<{ label: string; value: string }> }) {
  return (
    <dl className="mt-4 grid grid-cols-3 gap-2">
      {items.map((f) => (
        <div key={f.label} className="rounded-2xl px-3 py-2.5" style={{ background: "var(--surface-2)" }}>
          <dt className="text-[12px] text-sub">{f.label}</dt>
          <dd className="tabular mt-0.5 text-[15px] font-bold">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Header({ v }: { v: VaultInfo }) {
  return (
    <div className="flex items-center gap-3">
      <Orb tone={RISK_TONE[v.risk]} size="lg">
        <Plant size={26} weight="fill" />
      </Orb>
      <div className="min-w-0 flex-1">
        <p className="text-[18px] font-bold leading-tight">{v.name}</p>
        <p className="text-[13px] text-sub">{v.protocol}</p>
      </div>
      <TagChip tone={RISK_TONE[v.risk]}>{RISK_LABEL[v.risk]}</TagChip>
    </div>
  );
}

function WhereFrom({ v }: { v: VaultInfo }) {
  return (
    <GlassCard className="p-4">
      <h2 className="text-[16px] font-bold">Where the yield comes from</h2>
      <p className="mt-1 text-[14px] text-sub">{v.source}</p>
    </GlassCard>
  );
}

/** Jupiter Lend USDC: real rate, 30-day average, your position, deposit and withdraw. */
function JupiterVault({ v }: { v: VaultInfo }) {
  const [deposited, setDeposited] = useState(false);
  const state = useEarn();
  const { d, earn, position, live } = state;
  const rates = rateDisplay(d?.avg30dBps, d?.vault.rateBps);

  return (
    <>
      <GlassCard strong className="p-5">
        <Header v={v} />
        {d && !live ? (
          <div className="mt-3">
            <MainnetChip />
          </div>
        ) : null}
        {earn.loading ? (
          <div className="mt-4 h-12 w-40 animate-pulse rounded-xl" style={{ background: "var(--chip-neutral-bg)" }} />
        ) : !d ? (
          <RateUnavailable className="mt-4" onRetry={earn.reload} />
        ) : (
          <>
            <p className="mt-4 flex items-baseline gap-2">
              <CountRate bps={d.avg30dBps ?? d.vault.rateBps} className="text-[44px] leading-none" />
              <span className="text-[14px] text-sub">{rates.isAverage ? "30-day average" : "a year today"}</span>
            </p>
            {rates.isAverage ? <p className="mt-1 text-[14px] font-semibold text-green">{rates.small} · variable</p> : null}
            <Facts
              items={[
                { label: "In the vault", value: `${compactUsd(BigInt(d.vault.totalAssetsBase) / 1_000_000n)}` },
                { label: "Withdraw", value: v.withdraw },
                { label: "Type", value: v.kind },
              ]}
            />
          </>
        )}
        {position > 0n ? (
          <p className="mt-4 text-[14px]">
            You have <strong>{usdc(position)} USDC</strong> in this vault.{" "}
            <Link href="/grow/earn" className="font-semibold text-teal underline-offset-2 hover:underline">
              Your Earn
            </Link>
          </p>
        ) : null}
      </GlassCard>

      <TrustLine />

      {/* After a deposit, stay here: the result banner (and "still confirming", with
          its Solscan link) stays in view, and Your Earn is one tap away. */}
      <EarnActions state={state} addLabel="Add funds" onDone={(kind) => setDeposited(kind === "deposit")} />
      {deposited ? (
        <PillLink data-rise href="/grow/earn" variant="secondary" size="lg">
          See it in Your Earn
        </PillLink>
      ) : null}

      <WhereFrom v={v} />
      <RiskCard />
      <p data-rise className="px-1 text-[12px] leading-relaxed text-sub">
        {EARN_RISK} Rate now: Jupiter Lend, variable{asOfText(d?.asOf)}. 30-day average: DeFiLlama. Your USDC stays in your own wallet as a Jupiter Lend position.
      </p>
    </>
  );
}

/** Every vault in the list is Jupiter Lend USDC (round 1): one real screen, no compare-only pages. */
export function VaultDetailScreen({ slug }: { slug: string }) {
  const v = vaultBySlug(slug);
  if (!v) return null;
  return <JupiterVault v={v} />;
}
