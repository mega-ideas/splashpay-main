"use client";

import { SubPage } from "@/components/shell/sub-page";
import { GlassCard } from "@/components/glass/glass-card";
import { CurrencyList } from "@/components/money/currency-picker";
import { useMoney } from "@/lib/client/currency";
import { CURRENCY_NAME } from "@/lib/currency";
import { useHydrated } from "@/lib/client/storage";

/**
 * Me → Display currency (Part 1, 16 Dec 2026). The same list the chip on Home
 * opens, with room for the sentence that matters: this changes the counting,
 * not the money.
 */
export function CurrencyScreen() {
  const money = useMoney();
  const mounted = useHydrated();

  return (
    <SubPage title="Display currency" back="/me">
      <div className="flex flex-col gap-3">
        <p className="px-1 text-[14px] text-sub">
          Amounts across Splashz are shown in this currency. Your balance is unchanged: it is the
          same USDC in your own wallet either way, and what a shop charges you is set by the shop.
        </p>
        <GlassCard rise={false} className="px-1 py-1">
          <CurrencyList />
        </GlassCard>
        <p className="px-1 text-[12.5px] text-sub">
          {mounted
            ? `Showing ${CURRENCY_NAME[money.currency]}${money.stale ? " · last good rate" : ""}`
            : null}
        </p>
        <p className="px-1 text-[12.5px] text-sub">
          Rates by CoinGecko, refreshed about once a minute. Until you choose, Splashz follows your
          browser&apos;s region.
        </p>
      </div>
    </SubPage>
  );
}
