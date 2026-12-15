"use client";

import { useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { ringgitParts } from "@/lib/money";
import { GSAP_EASE } from "@/lib/motion";
import { cn } from "@/lib/cn";

/**
 * A big ringgit amount; the currency label and the cents are smaller and
 * dimmed (spec 7a).
 * `countUp` animates from zero on mount with GSAP, stepping whole sen so the
 * display never shows a fractional cent. The accessible label always carries
 * the final value, so screen readers never hear the count.
 */
export function Amount({
  sen,
  className,
  currency = "RM",
  signed = false,
  countUp = false,
  name,
}: {
  sen: bigint | number;
  className?: string;
  currency?: string | null;
  signed?: boolean;
  countUp?: boolean;
  /**
   * What this amount is of, for screen readers: "USDC, RM 104.75".
   *
   * Two amounts on one screen can hold the same figure - a wallet with one
   * token has a total equal to that token's row - and read out bare they are
   * the same sentence twice with no way to tell which is which.
   */
  name?: string;
}) {
  const root = useRef<HTMLSpanElement>(null);
  const wholeRef = useRef<HTMLSpanElement>(null);
  const centsRef = useRef<HTMLSpanElement>(null);
  const target = typeof sen === "bigint" ? sen : BigInt(sen);
  const parts = ringgitParts(target, signed);
  const value = `${parts.sign}${currency ? `${currency} ` : ""}${parts.whole}.${parts.cents}`;
  const label = name ? `${name}, ${value}` : value;

  useGSAP(
    () => {
      if (!countUp) return;
      // Count-up only for amounts a float can hold exactly (< 2^53 sen).
      const end = Number(target < 0n ? -target : target);
      if (!Number.isSafeInteger(end) || end === 0) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const counter = { v: 0 };
        gsap.to(counter, {
          v: end,
          duration: 1.1,
          ease: GSAP_EASE.enter,
          onUpdate: () => {
            const p = ringgitParts(Math.round(counter.v));
            if (wholeRef.current) wholeRef.current.textContent = p.whole;
            if (centsRef.current) centsRef.current.textContent = `.${p.cents}`;
          },
        });
      });
      return () => mm.revert();
    },
    { scope: root, dependencies: [target.toString(), countUp], revertOnUpdate: true },
  );

  return (
    <span ref={root} className={cn("amount inline-flex items-baseline", className)} aria-label={label} role="text">
      <span aria-hidden="true">
        {parts.sign}
        {currency ? <span className="cur mr-[0.18em]">{currency}</span> : null}
        <span ref={wholeRef}>{parts.whole}</span>
        <span ref={centsRef} className="cents">
          .{parts.cents}
        </span>
      </span>
    </span>
  );
}
