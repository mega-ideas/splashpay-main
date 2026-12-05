"use client";

import Link from "next/link";
import { Plant } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { EarnActions, useEarn, usdc } from "@/components/grow/earn-flow";
import { MainnetOnly, RiskCard, SoonChip, TagChip } from "@/components/grow/bits";
import { useJson } from "@/lib/client/hooks";
import { formatBps } from "@/lib/earn";
import { EARN_RISK, RISK_LABEL, compactUsd, rateText, vaultBySlug, type VaultInfo, type YieldsResponse } from "@/lib/yields";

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
        {v.actionable ? <Plant size={26} weight="fill" /> : <span className="text-[13px] font-bold">{v.asset}</span>}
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
  const state = useEarn();
  const { d, earn, position, live } = state;

  return (
    <>
      {d && !live ? <MainnetOnly reason={d.reason} /> : null}

      <GlassCard strong className="p-5">
        <Header v={v} />
        {earn.loading ? (
          <div className="mt-4 h-12 w-40 animate-pulse rounded-xl" style={{ background: "var(--chip-neutral-bg)" }} />
        ) : earn.error || !d ? (
          <p className="mt-4 text-[15px] font-semibold text-sub">Rate unavailable right now. {earn.error}</p>
        ) : (
          <>
            <p className="mt-4 flex items-baseline gap-2">
              <span className="amount text-[44px] leading-none">{d.avg30dBps !== null ? formatBps(d.avg30dBps) : formatBps(d.vault.rateBps)}</span>
              <span className="text-[14px] text-sub">{d.avg30dBps !== null ? "30-day average" : "a year now"}</span>
            </p>
            {d.avg30dBps !== null ? <p className="mt-1 text-[14px] font-semibold text-green">{formatBps(d.vault.rateBps)} a year now · variable</p> : null}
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

      <EarnActions state={state} addLabel="Add funds" />

      <WhereFrom v={v} />
      <RiskCard />
      <p data-rise className="px-1 text-[12px] leading-relaxed text-sub">
        {EARN_RISK} Rate now: Jupiter Lend. 30-day average: DeFiLlama. Your USDC stays in your own wallet as a Jupiter Lend position.
      </p>
    </>
  );
}

/** Any other vault: DeFiLlama numbers for information; depositing is coming soon. */
function InfoVault({ v }: { v: VaultInfo }) {
  const yields = useJson<YieldsResponse>("/api/yields");
  const y = yields.data?.vaults.find((r) => r.slug === v.slug) ?? null;

  return (
    <>
      <GlassCard strong className="p-5">
        <Header v={v} />
        {yields.loading ? (
          <div className="mt-4 h-12 w-40 animate-pulse rounded-xl" style={{ background: "var(--chip-neutral-bg)" }} />
        ) : (
          <>
            <p className="mt-4 flex items-baseline gap-2">
              <span className={y?.apy30dBps != null ? "amount text-[44px] leading-none" : "text-[20px] font-bold text-sub"}>{rateText(y?.apy30dBps)}</span>
              <span className="text-[14px] text-sub">30-day average</span>
            </p>
            <p className="mt-1 text-[14px] text-sub">{y?.apyBps != null ? `${rateText(y.apyBps)} latest · variable` : "Latest rate unavailable"}</p>
            <Facts
              items={[
                { label: "In the vault", value: compactUsd(y?.tvlUsd) },
                { label: "Withdraw", value: v.withdraw },
                { label: "Type", value: v.kind },
              ]}
            />
          </>
        )}
      </GlassCard>

      <GlassCard className="flex items-center gap-3 p-4">
        <p className="flex-1 text-[14px]">You can&apos;t put money into this vault from Splash yet. It&apos;s here so you can compare.</p>
        <SoonChip />
      </GlassCard>
      <PillButton size="lg" disabled data-rise>
        Add funds · coming soon
      </PillButton>

      <WhereFrom v={v} />
      <RiskCard />
      <p data-rise className="px-1 text-[12px] leading-relaxed text-sub">
        {EARN_RISK} Data by DeFiLlama{yields.data?.stale ? " (last good copy)" : ""}. Not financial advice.
      </p>
    </>
  );
}

export function VaultDetailScreen({ slug }: { slug: string }) {
  const v = vaultBySlug(slug);
  if (!v) return null;
  return v.actionable ? <JupiterVault v={v} /> : <InfoVault v={v} />;
}
