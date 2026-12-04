"use client";

import { useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { GSAP_EASE, RISE } from "@/lib/motion";

/**
 * The one entrance pattern: every [data-rise] child rises 16 px and fades in,
 * 0.6 s, 60 ms apart, hero first (document order). Under reduced motion the
 * items are simply shown. Items start hidden only via `.js [data-rise]` in
 * CSS, so nothing stays invisible if this never runs.
 */
export function RiseIn({ children, className }: { children: React.ReactNode; className?: string }) {
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const items = gsap.utils.toArray<HTMLElement>("[data-rise]");
      if (items.length === 0) return;
      const mm = gsap.matchMedia();
      mm.add(
        { motion: "(prefers-reduced-motion: no-preference)", reduced: "(prefers-reduced-motion: reduce)" },
        (ctx) => {
          if (ctx.conditions?.reduced) {
            gsap.set(items, { opacity: 1, y: 0 });
            return;
          }
          gsap.fromTo(
            items,
            { opacity: 0, y: RISE.y },
            {
              opacity: 1,
              y: 0,
              duration: RISE.duration,
              ease: GSAP_EASE.enter,
              // Keep the whole cascade under 500 ms of stagger.
              stagger: { each: RISE.stagger, amount: Math.min(0.48, RISE.stagger * items.length) },
              clearProps: "transform",
            },
          );
        },
      );
      return () => mm.revert();
    },
    { scope },
  );

  return (
    <div ref={scope} className={className}>
      {children}
    </div>
  );
}
