"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { motion } from "motion/react";
import { ArrowDown, Bank, Buildings, CaretRight, Coins, Plant, ShieldCheck } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { Amount } from "@/components/glass/amount";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useBalances, usePrices, type BalancesResponse } from "@/lib/client/hooks";
import { RATE_SCALE, formatRinggit, formatUnits } from "@/lib/money";
import { SHEET_SPRING } from "@/lib/motion";
import { cn } from "@/lib/cn";

export type Unit = "MYR" | "USD";

const TONE: Record<string, OrbTone> = { USDC: "blue", USDT: "green", MYRC: "gold" };

/**
 * Coin badge: the CoinGecko image when it has loaded (runtime only, never
 * bundled), otherwise a flat circle in the coin's colour with its ticker.
 */
export function TokenBadge({ symbol, image, size = "md" }: { symbol: string; image?: string | null; size?: "md" | "lg" }) {
  const px = size === "lg" ? 58 : 44;
  if (image) return <Image src={image} alt="" width={px} height={px} className="shrink-0 rounded-full" style={{ width: px, height: px }} />;
  return (
    <Orb tone={TONE[symbol] ?? "ink"} size={size}>
      <span className={cn("font-bold tracking-tight", size === "lg" ? "text-[14px]" : "text-[11px]")}>{symbol.slice(0, 4)}</span>
    </Orb>
  );
}

/** US cents from sen at CoinGecko's MYR-per-USDC rate (1e8 fixed point). */
export function senToUsdCents(sen: bigint, myrPerUsdc: bigint | null): bigint | null {
  return myrPerUsdc && myrPerUsdc > 0n ? (sen * RATE_SCALE) / myrPerUsdc : null;
}

/** "≈ RM 420.00" or "≈ US$ 101.45" for a row; null when there's no price. */
export function approxValue(sen: string | null, unit: Unit, myrPerUsdc: bigint | null): string | null {
  if (sen === null) return null;
  const s = BigInt(sen);
  if (unit === "MYR") return `≈ ${formatRinggit(s)}`;
  const c = senToUsdCents(s, myrPerUsdc);
  return c === null ? null : `≈ US$ ${formatUnits(c, 2)}`;
}

export function UnitSwitch({ unit, onChange, id }: { unit: Unit; onChange: (u: Unit) => void; id: string }) {
  return (
    <div role="radiogroup" aria-label="Show in" className="relative flex rounded-full p-1" style={{ background: "var(--chip-neutral-bg)" }}>
      {(["MYR", "USD"] as const).map((u) => (
        <button
          key={u}
          type="button"
          role="radio"
          aria-checked={unit === u}
          onClick={() => onChange(u)}
          className={cn("relative min-h-11 min-w-11 rounded-full px-3.5 text-[13px] font-bold", unit === u ? "text-[var(--btn-primary-text)]" : "text-ink")}
        >
          {unit === u ? <motion.span layoutId={id} className="btn-primary absolute inset-0 rounded-full" transition={SHEET_SPRING} /> : null}
          <span className="relative">{u}</span>
        </button>
      ))}
    </div>
  );
}

function BalanceCard({ data, error, unit, setUnit }: { data: BalancesResponse | null; error: string | null; unit: Unit; setUnit: (u: Unit) => void }) {
  const totalSen = data ? BigInt(data.totalSen) : null;
  const rate = data?.myrPerUsdc ? BigInt(data.myrPerUsdc) : null;
  const usdCents = totalSen !== null ? senToUsdCents(totalSen, rate) : null;
  return (
    <GlassCard strong className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-[15px] text-sub">Wallet balance</p>
        <UnitSwitch unit={unit} onChange={setUnit} id="assets-unit" />
      </div>
      <div className="mt-4 min-h-[56px]">
        {totalSen === null && !error ? (
          <div className="h-[48px] w-52 animate-pulse rounded-2xl" style={{ background: "var(--chip-neutral-bg)" }} />
        ) : totalSen === null ? (
          <p className="text-[15px] text-red">Couldn&apos;t load your balance. {error}</p>
        ) : unit === "MYR" ? (
          <Amount sen={totalSen} className="text-[46px]" />
        ) : usdCents !== null ? (
          <Amount sen={usdCents} currency="US$" className="text-[46px]" />
        ) : (
          <p className="text-[15px] text-sub">US$ view needs a CoinGecko rate.</p>
        )}
      </div>
      <p className="mt-2 text-[13px] text-sub">
        {unit === "MYR" && usdCents !== null ? `≈ US$ ${formatUnits(usdCents, 2)} · ` : null}
        {unit === "USD" && totalSen !== null ? `≈ ${formatRinggit(totalSen)} · ` : null}
        rates by CoinGecko{data?.priceStale ? " (last good price)" : ""}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <PillLink href="/add">
          <ArrowDown size={18} weight="bold" aria-hidden="true" /> Deposit
        </PillLink>
        <PillLink href="/cash-out" variant="secondary">
          <Bank size={18} weight="bold" aria-hidden="true" /> Cash out
        </PillLink>
      </div>
    </GlassCard>
  );
}

function TokenList({ data, unit, images }: { data: BalancesResponse | null; unit: Unit; images: Record<string, string> }) {
  const rate = data?.myrPerUsdc ? BigInt(data.myrPerUsdc) : null;
  if (!data) return <div className="h-40 animate-pulse rounded-[var(--radius-card)]" style={{ background: "var(--chip-neutral-bg)" }} />;
  return (
    <GlassCard className="px-4 py-1">
      <ul aria-label="Your tokens">
        {data.tokens.map((t, i) => {
          const value = approxValue(t.sen, unit, rate);
          return (
            <li key={t.mint} className={cn(i > 0 && "border-t border-line")}>
              <Link href={`/assets/${t.symbol}`} className="press flex min-h-16 items-center gap-3 py-2.5">
                <TokenBadge symbol={t.symbol} image={images[t.symbol]} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold">{t.symbol}</span>
                  <span className="block truncate text-[13px] text-sub">{t.name}</span>
                </span>
                <span className="flex flex-col items-end">
                  <span className="tabular text-[16px] font-semibold">{formatUnits(BigInt(t.base), t.decimals, 2)}</span>
                  <span className="tabular text-[13px] text-sub">{value ?? "No price right now"}</span>
                </span>
                <CaretRight size={16} className="text-sub" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </GlassCard>
  );
}

export function AssetsScreen() {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const balances = useBalances(address);
  const prices = usePrices();
  const [unit, setUnit] = useState<Unit>("MYR");
  const [tab, setTab] = useState<"crypto" | "fiat">("crypto");

  if (!wallet.configured || !address) {
    return (
      <GlassCard data-rise strong className="flex flex-col items-start gap-3 p-5">
        <Orb tone="gold" size="lg">
          <Coins size={26} weight="fill" />
        </Orb>
        <h2 className="text-[20px] font-bold">Sign in to see your assets</h2>
        <p className="text-[15px] text-sub">Your stablecoins, in RM or US$. Splashz never holds your money.</p>
        {wallet.configured ? (
          <PillButton onClick={wallet.login}>Sign in</PillButton>
        ) : (
          <p className="text-[13px] text-sub">Sign-in isn&apos;t set up on this deployment (NEXT_PUBLIC_PRIVY_APP_ID).</p>
        )}
      </GlassCard>
    );
  }

  return (
    <>
      <div data-rise>
        <BalanceCard data={balances.data} error={balances.error} unit={unit} setUnit={setUnit} />
      </div>

      <Link data-rise href="/grow/explore" className="glass press flex min-h-16 items-center gap-3 p-3">
        <Orb tone="green" size="md">
          <Plant size={20} weight="fill" />
        </Orb>
        <span className="flex-1">
          <span className="block text-[15px] font-semibold">Earn</span>
          <span className="block text-[13px] text-sub">Explore stablecoin vaults on Jupiter Lend</span>
        </span>
        <CaretRight size={16} className="text-sub" aria-hidden="true" />
      </Link>

      <nav data-rise aria-label="More with your money" className="grid grid-cols-2 gap-3">
        <Link href="/cash-out" className="glass press flex min-h-[112px] flex-col items-start gap-2 p-3.5">
          <Orb tone="violet" size="md">
            <Bank size={20} weight="fill" />
          </Orb>
          <span>
            <span className="block text-[15px] font-semibold">Cash out</span>
            <span className="block text-[13px] text-sub">To your own exchange account</span>
          </span>
        </Link>
        <Link href="/grow/funds" className="glass press flex min-h-[112px] flex-col items-start gap-2 p-3.5">
          <Orb tone="teal" size="md">
            <ShieldCheck size={20} weight="fill" />
          </Orb>
          <span>
            <span className="block text-[15px] font-semibold">Shariah funds</span>
            <span className="mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
              Coming soon
            </span>
          </span>
        </Link>
      </nav>

      <div data-rise role="tablist" aria-label="Asset type" className="flex gap-5 border-b border-line px-1">
        {(
          [
            ["crypto", "Crypto"],
            ["fiat", "Fiat"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            onClick={() => setTab(id)}
            className={cn(
              "-mb-px min-h-11 border-b-[3px] px-0.5 text-[17px]",
              tab === id ? "border-[var(--text)] font-bold text-ink" : "border-transparent font-medium text-sub",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "crypto" ? (
        <section data-rise id="panel-crypto" role="tabpanel" aria-labelledby="tab-crypto" className="flex flex-col gap-2">
          <h2 className="px-1 text-[15px] font-semibold text-sub">On Solana</h2>
          {balances.error && !balances.data ? (
            <GlassCard className="p-4">
              <p className="text-[14px] text-red">Couldn&apos;t load your tokens. {balances.error}</p>
            </GlassCard>
          ) : (
            <TokenList data={balances.data} unit={unit} images={prices.data?.images ?? {}} />
          )}
        </section>
      ) : (
        <section data-rise id="panel-fiat" role="tabpanel" aria-labelledby="tab-fiat">
          <GlassCard className="flex items-start gap-3 p-4">
            <Orb tone="teal" size="md">
              <Buildings size={20} weight="fill" />
            </Orb>
            <span className="flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-[16px] font-semibold">RM and USD accounts</span>
                <span className="rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
                  Coming soon
                </span>
              </span>
              <span className="mt-1 block text-[14px] text-sub">
                Hold ringgit and dollars next to your stablecoins, with a licensed partner. Not available yet.
              </span>
            </span>
          </GlassCard>
        </section>
      )}

      <p data-rise className="px-1 text-center text-[12px] text-faint">
        Price data by CoinGecko · Splashz never holds your money
      </p>
    </>
  );
}
