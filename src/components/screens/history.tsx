"use client";

import Link from "next/link";
import { CaretRight } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { PillButton } from "@/components/glass/pill-button";
import { ActivityRows, rowsFor } from "@/components/screens/asset-detail";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useJson } from "@/lib/client/hooks";
import { cachedProofHeaders } from "@/lib/client/wallet-proof";
import type { ActivityItem } from "@/lib/activity";

/**
 * Every payment this wallet has made or received, newest first - cafe orders,
 * sends, receives, cash-outs and deposits in one list.
 *
 * What is NOT here, and why: Earn deposits and withdrawals, swaps and
 * converts. The app records none of them anywhere, so a row for one would be
 * invented. The note at the bottom says so rather than leaving someone to
 * wonder where their Earn move went.
 *
 * Amounts follow the asset pages exactly, through the same rowsFor: a cafe
 * order shows the RM bill it paid, everything else shows token units. The two
 * are deliberately not reconciled here - an RM figure for a transfer would
 * need a rate from the day it happened, which nothing stores.
 */

/** Plenty for a hackathon wallet, and the server clamps it anyway. */
const LIMIT = 60;

export function HistoryScreen() {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;

  if (!address) {
    return (
      <GlassCard className="px-4 py-5 text-center">
        <p className="text-[15px] font-semibold">Your payments, in one list</p>
        <p className="mt-1 text-[14px] text-sub">
          {wallet.configured
            ? "Sign in to see what you have paid and received."
            : "Sign-in isn't available right now. Try again in a few minutes."}
        </p>
        {wallet.configured ? (
          <PillButton className="mt-4 w-full" onClick={wallet.login}>
            Sign in
          </PillButton>
        ) : null}
      </GlassCard>
    );
  }

  return <Feed address={address} />;
}

function Feed({ address }: { address: string }) {
  const { data, error } = useJson<{ items: ActivityItem[] }>(`/api/activity?owner=${address}&limit=${LIMIT}`, {
    refreshMs: 30_000,
    headers: cachedProofHeaders(address),
  });
  const rows = data ? rowsFor(data.items, "all") : [];

  return (
    <>
      <section data-rise className="flex flex-col gap-2" aria-labelledby="history-title">
        <h2 id="history-title" className="px-1 text-[15px] font-semibold text-sub">
          All payments
        </h2>
        <ActivityRows
          rows={rows}
          label="All activity"
          empty="Nothing yet. Your first payment shows up here."
          loading={!data}
          error={error}
        />
      </section>

      <GlassCard data-rise className="px-4">
        <Link href="/assets" className="press flex min-h-14 items-center gap-3 py-2 text-left">
          <span className="flex-1 text-[15px] font-semibold">By asset</span>
          <CaretRight size={16} className="shrink-0 text-sub" aria-hidden="true" />
        </Link>
      </GlassCard>

      <p data-rise className="px-1 text-[12px] leading-relaxed text-sub">
        Earn deposits and withdrawals aren&apos;t listed here. Splashz never holds your money, so every row is a transaction you
        signed; open one to see it on Solana.
      </p>
    </>
  );
}
