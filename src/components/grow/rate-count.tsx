"use client";

import { useRef, useState } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { ArrowClockwise } from "@phosphor-icons/react";
import { Amount } from "@/components/glass/amount";
import { GSAP_EASE } from "@/lib/motion";
import { cn } from "@/lib/cn";

/**
 * True while `value` is still the first value this screen showed. Earn data
 * refreshes every minute and a position grows by a hair each time, so a
 * count-up keyed to the value would replay from zero; this lets it play once.
 */
export function useCountOnce(value: bigint | number | null): boolean {
  const [first, setFirst] = useState<bigint | number | null>(value);
  const [moved, setMoved] = useState(false);
  if (first === null && value !== null) setFirst(value);
  else if (!moved && first !== null && value !== null && value !== first) setMoved(true);
  return value !== null && !moved && (first === null || value === first);
}

/** 447 -> "4.47%", integer maths. */
function bpsText(bps: number): string {
  const b = Math.max(0, Math.round(bps));
  return `${Math.floor(b / 100)}.${String(b % 100).padStart(2, "0")}%`;
}

function CountingRate({ bps, className }: { bps: number; className?: string }) {
  const root = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  // Mount only: the caller swaps to a still copy (new key) when the value moves.
  useGSAP(
    () => {
      const end = Math.round(bps);
      if (!Number.isSafeInteger(end) || end <= 0) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const counter = { v: 0 };
        gsap.to(counter, {
          v: end,
          duration: 1.1,
          ease: GSAP_EASE.enter,
          onUpdate: () => {
            if (text.current) text.current.textContent = bpsText(counter.v);
          },
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );
  return (
    <span ref={root} className={cn("amount", className)} role="text" aria-label={bpsText(bps)}>
      <span ref={text} aria-hidden="true">
        {bpsText(bps)}
      </span>
    </span>
  );
}

/** A big rate that counts up once on load (off under reduced motion). */
export function CountRate({ bps, className }: { bps: number; className?: string }) {
  const count = useCountOnce(bps);
  return count ? (
    <CountingRate key="count" bps={bps} className={className} />
  ) : (
    <span key="still" className={cn("amount", className)}>
      {bpsText(bps)}
    </span>
  );
}

/** A big ringgit amount that counts up once on load (Home's Amount). */
export function CountAmount({ sen, className }: { sen: bigint; className?: string }) {
  const count = useCountOnce(sen);
  return <Amount key={count ? "count" : "still"} sen={sen} countUp={count} className={className} />;
}

/** The rate source failed: say so, and offer a retry (no bare "–"). */
export function RateUnavailable({ onRetry, className }: { onRetry: () => void; className?: string }) {
  return (
    <div role="status" className={cn("flex items-center gap-3", className)}>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-bold">Rate unavailable</span>
        <span className="block text-[13px] text-sub">Jupiter Lend isn&apos;t answering right now.</span>
      </span>
      <button type="button" onClick={onRetry} className="press btn-secondary inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-line px-4 text-[14px] font-semibold">
        <ArrowClockwise size={16} weight="bold" aria-hidden="true" />
        Retry
      </button>
    </div>
  );
}
