"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowDown, Bank, CaretRight, Plant } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { Amount } from "@/components/glass/amount";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useBalances, usePrices, type BalancesResponse } from "@/lib/client/hooks";
import { RATE_SCALE, formatRinggit, formatUnits } from "@/lib/money";
import { cn } from "@/lib/cn";
import { TokenCheckChip } from "@/components/token-check/token-check-card";
import { CashAccounts } from "@/components/screens/cash-accounts";
import { publicConfig } from "@/lib/config";
import { CurrencyChip } from "@/components/money/currency-picker";
import { useMoney } from "@/lib/client/currency";
import { CURRENCY_DECIMALS, CURRENCY_SYMBOL, formatDisplay, type DisplayCurrency } from "@/lib/currency";
import { ArtHero } from "@/components/blueprint/blueprint-art";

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

/**
 * "≈ RM 420.00", "≈ Rp 16,000" - a row's worth in whatever the user is
 * looking at. Null when CoinGecko has no price for the token, which the row
 * then says in words rather than showing a zero.
 */
export function approxValue(
  sen: string | null,
  convert: (s: bigint) => bigint | null,
  currency: DisplayCurrency,
): string | null {
  if (sen === null) return null;
  const minor = convert(BigInt(sen));
  return minor === null ? null : `≈ ${formatDisplay(minor, currency)}`;
}

function BalanceCard({ data, error }: { data: BalancesResponse | null; error: string | null }) {
  const money = useMoney();
  const totalSen = data ? BigInt(data.totalSen) : null;
  const rate = data?.myrPerUsdc ? BigInt(data.myrPerUsdc) : null;
  const usdCents = totalSen !== null ? senToUsdCents(totalSen, rate) : null;
  const shown = money.convert(totalSen);
  return (
    <GlassCard strong className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-[15px] text-sub">Wallet balance</p>
        <CurrencyChip />
      </div>
      <div className="mt-4 min-h-[56px]">
        {totalSen === null && !error ? (
          <div className="h-[48px] w-52 animate-pulse rounded-2xl" style={{ background: "var(--chip-neutral-bg)" }} />
        ) : totalSen === null ? (
          <p className="text-[15px] text-red">Couldn&apos;t load your balance. {error}</p>
        ) : shown !== null ? (
          <Amount
            sen={shown}
            currency={CURRENCY_SYMBOL[money.currency]}
            decimals={CURRENCY_DECIMALS[money.currency]}
            className="text-[46px]"
          />
        ) : (
          <p className="text-[15px] text-sub">No {money.currency} rate from CoinGecko right now.</p>
        )}
      </div>
      <p className="mt-2 text-[13px] text-sub">
        {money.currency !== "MYR" && totalSen !== null ? `≈ ${formatRinggit(totalSen)} · ` : null}
        {money.currency === "MYR" && usdCents !== null ? `≈ US$ ${formatUnits(usdCents, 2)} · ` : null}
        rates by CoinGecko{money.stale || data?.priceStale ? " (last good price)" : ""}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <PillLink href="/add">
          {/* The screen this opens is called Add money, and Home's tile says
              Add. "Deposit" was a third name for one thing. */}
          <ArrowDown size={18} weight="bold" aria-hidden="true" /> Add money
        </PillLink>
        <PillLink href="/cash-out" variant="secondary">
          <Bank size={18} weight="bold" aria-hidden="true" /> Cash out
        </PillLink>
      </div>
    </GlassCard>
  );
}

function TokenList({ data, images }: { data: BalancesResponse | null; images: Record<string, string> }) {
  const money = useMoney();
  if (!data) return <div className="h-40 animate-pulse rounded-[var(--radius-card)]" style={{ background: "var(--chip-neutral-bg)" }} />;
  return (
    <GlassCard className="px-4 py-1">
      <ul aria-label="Your tokens">
        {data.tokens.map((t, i) => {
          const value = approxValue(t.sen, money.convert, money.currency);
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

/**
 * Everything else the wallet holds.
 *
 * The app settles in three tokens, but a wallet can hold anything someone
 * sent it or anything bridged in, and a balance screen that silently drops
 * those is lying by omission - the person can see them in any explorer.
 * So they are listed, priced where CoinGecko has a price, and each carries
 * the verdict from its checks, because the useful thing to know about a
 * token you did not choose is whether you can get out of it.
 */
function OtherTokens({ data }: { data: BalancesResponse | null }) {
  const money = useMoney();
  const others = data?.others ?? [];
  if (others.length === 0) return null;
  return (
    <section aria-labelledby="other-tokens" className="flex flex-col gap-2">
      <div className="px-1">
        <h2 id="other-tokens" className="text-[15px] font-semibold text-sub">
          Everything else you hold
        </h2>
        <p className="text-[12.5px] text-sub">
          Not part of your Splashz balance. Checks and prices by CoinGecko.
        </p>
      </div>
      <GlassCard className="px-4 py-1">
        <ul aria-label="Other tokens">
          {others.map((t, i) => (
            <li key={t.mint} className={cn(i > 0 && "border-t border-line")}>
              <div className="flex min-h-16 items-center gap-3 py-2.5">
                <TokenBadge symbol={t.symbol ?? "?"} image={t.imageUrl} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-[16px] font-semibold">{t.symbol ?? "Unknown token"}</span>
                    {t.verdict ? <TokenCheckChip verdict={t.verdict} /> : null}
                  </span>
                  <span className="block truncate text-[13px] text-sub">{t.headline ?? t.name ?? "No details from CoinGecko"}</span>
                </span>
                <span className="flex flex-col items-end">
                  <span className="tabular text-[16px] font-semibold">{formatUnits(BigInt(t.base), t.decimals, 2)}</span>
                  <span className="tabular text-[13px] text-sub">{approxValue(t.sen, money.convert, money.currency) ?? "No price right now"}</span>
                </span>
              </div>
            </li>
          ))}
        </ul>
      </GlassCard>
    </section>
  );
}

export function AssetsScreen() {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const balances = useBalances(address);
  const prices = usePrices();
  // Crypto and cash, the way a person already expects to see them. The cash
  // side is a concept and says so on its own panel, so the tab itself can
  // stay plain rather than shouting a warning the moment you look at it.
  const [tab, setTab] = useState<"crypto" | "cash">("crypto");

  if (!wallet.configured || !address) {
    return (
      <GlassCard data-rise strong className="flex flex-col items-start gap-3 p-5">
        <ArtHero name="scene-wallet" />
        <h2 className="text-[20px] font-bold">Sign in to see your assets</h2>
        <p className="text-[15px] text-sub">Your stablecoins, counted in your own currency. Splashz never holds your money.</p>
        {wallet.configured ? (
          <PillButton onClick={wallet.login}>Sign in</PillButton>
        ) : (
          <p className="text-[13px] text-sub">Sign-in isn&apos;t available right now. Try again in a few minutes.</p>
        )}
      </GlassCard>
    );
  }

  return (
    <>
      <div data-rise>
        <BalanceCard data={balances.data} error={balances.error} />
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

      {/* Add money and Cash out used to appear twice on this screen: once as
          the pair of buttons on the balance card, and again as two large
          tiles right underneath, with a third name ("Deposit", "Add") for
          the same two destinations. Four controls, two places to go. The
          buttons sit above the fold and win; the tiles are gone, and what
          they explained now belongs on the screens they opened. */}

      {/* Crypto only: there are no fiat accounts in Splashz (round 1). */}
      <section data-rise className="flex flex-col gap-2" aria-labelledby="assets-solana">
        <h2 id="assets-solana" className="px-1 text-[15px] font-semibold text-sub">
          On Solana
        </h2>
        {balances.error && !balances.data ? (
          <GlassCard className="p-4">
            <p className="text-[14px] text-red">Couldn&apos;t load your tokens. {balances.error}</p>
          </GlassCard>
        ) : (
          <>
            {publicConfig.fiat ? (
              <div role="tablist" aria-label="Balance type" className="flex gap-1 rounded-full p-1" style={{ background: "var(--chip-neutral-bg)" }}>
                {(["crypto", "cash"] as const).map((t) => (
                  <button
                    key={t}
                    role="tab"
                    type="button"
                    aria-selected={tab === t}
                    onClick={() => setTab(t)}
                    className={cn(
                      "press min-h-11 flex-1 rounded-full text-[14.5px] font-semibold capitalize",
                      tab === t ? "bg-[var(--surface)] shadow-[var(--shadow)]" : "text-sub",
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            ) : null}
            {tab === "cash" && publicConfig.fiat ? (
              <CashAccounts balances={balances.data} />
            ) : (
              <>
                <TokenList data={balances.data} images={prices.data?.images ?? {}} />
                <OtherTokens data={balances.data} />
              </>
            )}
          </>
        )}
      </section>

      <p data-rise className="px-1 text-center text-[12px] text-sub">
        Price data by CoinGecko · Splashz never holds your money
      </p>
    </>
  );
}
