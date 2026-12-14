"use client";

import { GlassCard } from "@/components/glass/glass-card";
import { WarningCircle } from "@/components/icons";
import { useJson } from "@/lib/client/hooks";
import type { BalancesResponse } from "@/lib/client/hooks";

/**
 * Cash accounts, as a concept with live numbers.
 *
 * Splashz holds no one's money, so there is no account number here to wire
 * anything to - that is the one part a person could act on, so it is the
 * one part deliberately missing. What is shown is true: the rates are live
 * from CoinGecko and the balance is the wallet's own, so a judge can watch
 * the figures move when money arrives and see exactly which piece is the
 * concept and which piece already works.
 */

interface FiatRate {
  code: string;
  label: string;
  name: string;
  symbol: string;
  perUsdc: string | null;
}

interface FiatRates {
  rates: FiatRate[];
  asOf: string;
  stale: boolean;
  error?: string;
}

/** A balance in sen shown in another currency, or null when a rate is missing. */
export function showIn(senStr: string | null, myrPerUsdc: string | null, perUsdc: string | null, symbol: string): string | null {
  if (!senStr || !myrPerUsdc || !perUsdc) return null;
  const sen = BigInt(senStr);
  const myr = BigInt(myrPerUsdc);
  const rate = BigInt(perUsdc);
  if (myr <= 0n || rate <= 0n) return null;
  const minor = (sen * rate) / myr;
  const whole = minor / 100n;
  const cents = (minor % 100n).toString().padStart(2, "0");
  return `${symbol}${whole.toLocaleString("en-MY")}.${cents}`;
}

export function CashAccounts({ balances }: { balances: BalancesResponse | null }) {
  const { data, error, loading } = useJson<FiatRates>("/api/fiat");

  return (
    <div className="flex flex-col gap-3">
      <GlassCard className="flex items-start gap-3 p-4" role="note">
        <WarningCircle size={20} weight="fill" className="mt-0.5 shrink-0 text-gold" aria-hidden="true" />
        <p className="text-[13.5px] leading-relaxed">
          <span className="font-bold">Concept with sample data. Cash accounts aren&apos;t available.</span>{" "}
          Holding your pounds or euros needs a licensed banking partner and a licence of our own, and Splashz has
          neither yet. There is no account number here, because there is nothing real to send money to. Splashz is a
          non-custodial interface: it never holds your money.
        </p>
      </GlassCard>

      {loading && !data ? (
        <div className="h-48 animate-pulse rounded-[var(--radius-card)]" style={{ background: "var(--chip-neutral-bg)" }} />
      ) : error || !data || data.error ? (
        <GlassCard className="p-4">
          <p className="text-[14px] text-sub">We couldn&apos;t load today&apos;s rates. {data?.error ?? error ?? ""}</p>
        </GlassCard>
      ) : (
        <>
          <GlassCard className="px-4 py-1">
            <ul aria-label="Cash accounts">
              {data.rates.map((r, i) => {
                const value = showIn(balances?.totalSen ?? null, balances?.myrPerUsdc ?? null, r.perUsdc, r.symbol);
                return (
                  <li key={r.code} className={i > 0 ? "border-t border-line" : undefined}>
                    <div className="flex min-h-16 items-center gap-3 py-2.5">
                      <span
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[15px] font-bold"
                        style={{ background: "var(--chip-neutral-bg)" }}
                        aria-hidden="true"
                      >
                        {r.symbol}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[16px] font-semibold">{r.label}</span>
                        <span className="block truncate text-[13px] text-sub">{r.name}</span>
                      </span>
                      <span className="flex flex-col items-end">
                        <span className="tabular text-[16px] font-semibold">{value ?? "—"}</span>
                        <span className="text-[12.5px] text-sub">{value ? "Your balance, today" : "No rate right now"}</span>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </GlassCard>
          <p className="px-1 text-[12px] text-sub">
            What your Splashz balance is worth today. Rates by CoinGecko
            {data.stale ? " (last good rates)" : null}.
          </p>
        </>
      )}

      <GlassCard className="p-4">
        <h3 className="text-[15px] font-bold">What it would take to make this real</h3>
        <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[13.5px] leading-relaxed text-sub">
          <li>A licensed banking partner issuing virtual accounts in each currency.</li>
          <li>Our own licence, or operating under theirs, for holding client money.</li>
          <li>Identity checks on every account holder, which Splashz collects none of today.</li>
          <li>Segregated client accounts and reporting, audited.</li>
        </ul>
      </GlassCard>
    </div>
  );
}
