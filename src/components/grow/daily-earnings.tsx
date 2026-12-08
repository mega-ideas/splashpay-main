"use client";

import { useEffect, useState } from "react";
import { GlassCard } from "@/components/glass/glass-card";
import { usdc } from "@/components/grow/earn-flow";
import { EARN_SEEN_KEY, accruedBase, parseSeen, perDayBase, serializeSeen, sinceLastVisitBase, startOfDayMs, type EarnSeen } from "@/lib/daily-earn";
import { formatRinggit, usdBaseToSen } from "@/lib/money";

// The previous visit, read once per page load (so a remount doesn't read the
// visit this page just saved).
let previousVisit: EarnSeen | null | undefined;

function useNow(stepMs: number): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = window.setInterval(tick, stepMs);
    return () => window.clearInterval(t);
  }, [stepMs]);
  return now;
}

/**
 * What Earn made since midnight (MYT), ticking every second: an estimate at
 * today's variable rate on the money in Earn. 0 before the first tick.
 */
export function useEarnedTodayBase(positionBase: bigint, rateBps: number): bigint {
  const now = useNow(1000);
  if (now === null || positionBase <= 0n) return 0n;
  return accruedBase(perDayBase(positionBase, rateBps), startOfDayMs(now), now);
}

/**
 * Why open Grow every day: what your Earn made today so far, ticking, and
 * since you last looked. Both are estimates at today's variable rate on the
 * money that's in Earn; the position Jupiter Lend reports stays the real
 * figure. The last visit is kept on this device only.
 */
export function DailyEarnings({ positionBase, rateBps, myrPerUsdc, asOf }: { positionBase: bigint; rateBps: number; myrPerUsdc: bigint | null; asOf?: string }) {
  const now = useNow(1000);
  const [since, setSince] = useState<{ base: bigint; at: number } | null>(null);

  useEffect(() => {
    if (positionBase <= 0n) return;
    if (previousVisit === undefined) {
      try {
        previousVisit = parseSeen(localStorage.getItem(EARN_SEEN_KEY));
      } catch {
        previousVisit = null;
      }
    }
    const t = Date.now();
    const base = sinceLastVisitBase(previousVisit ?? null, positionBase, rateBps, t);
    // Reading storage on mount is the external sync this effect exists for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (base !== null && previousVisit) setSince({ base, at: previousVisit.at });
    try {
      localStorage.setItem(EARN_SEEN_KEY, serializeSeen({ at: t, positionBase }));
    } catch {
      /* private mode: no "since last visit" next time */
    }
  }, [positionBase, rateBps]);

  if (positionBase <= 0n) return null;
  const perDay = perDayBase(positionBase, rateBps);
  const today = now === null ? 0n : accruedBase(perDay, startOfDayMs(now), now);
  const rm = (base: bigint) => (myrPerUsdc ? usdBaseToSen(base, myrPerUsdc) : null);
  const rmToday = rm(today);
  const rmDay = rm(perDay);
  const rateDate = asOf ? new Date(asOf).toLocaleDateString("en-MY", { day: "numeric", month: "short" }) : null;

  return (
    <section data-rise aria-labelledby="daily-earn-h">
    <GlassCard rise={false} className="p-4">
      <h2 id="daily-earn-h" className="flex items-center gap-2 text-[14px] font-semibold text-sub">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: "var(--green-text)" }} aria-hidden="true" />
        Earned today, so far
      </h2>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
        <span className="tabular amount text-[30px] font-bold leading-tight text-green" aria-hidden="true">
          +{usdc(today, 6)}
        </span>
        <span className="text-[14px] font-semibold text-sub" aria-hidden="true">
          USDC{rmToday !== null && rmToday > 0n ? ` ≈ ${formatRinggit(rmToday)}` : ""}
        </span>
        {/* Screen readers get the figure once, not every second. */}
        <span className="sr-only">About {usdc(today, 4)} USDC so far today</span>
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-2xl p-3" style={{ background: "var(--surface-2)" }}>
          <dt className="text-[12px] font-semibold text-sub">Since your last visit</dt>
          <dd className="tabular mt-0.5 text-[15px] font-bold">{since ? `+${usdc(since.base, 4)} USDC` : "Welcome back tomorrow"}</dd>
          {since ? (
            <dd className="text-[11.5px] text-sub">{new Date(since.at).toLocaleString("en-MY", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</dd>
          ) : null}
        </div>
        <div className="rounded-2xl p-3" style={{ background: "var(--surface-2)" }}>
          <dt className="text-[12px] font-semibold text-sub">A full day</dt>
          <dd className="tabular mt-0.5 text-[15px] font-bold">+{rmDay !== null ? formatRinggit(rmDay) : `${usdc(perDay, 4)} USDC`}</dd>
          <dd className="text-[11.5px] text-sub">at today&apos;s rate</dd>
        </div>
      </dl>
      <p className="mt-2.5 text-[11.5px] leading-relaxed text-sub">
        Estimates at today&apos;s variable rate{rateDate ? ` (Jupiter Lend, ${rateDate})` : " (Jupiter Lend)"}. The rate changes; your deposit above is the real figure.
      </p>
    </GlassCard>
    </section>
  );
}
