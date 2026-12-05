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
 *
 * Items that mount later (data arrives, a notice appears) rise in when they
 * show up, so nothing waits hidden behind the CSS rule.
 */
export function RiseIn({ children, className }: { children: React.ReactNode; className?: string }) {
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    (_ctx, contextSafe) => {
      const root = scope.current;
      if (!root || !contextSafe) return;
      const seen = new WeakSet<Element>();

      const play = contextSafe((all: HTMLElement[]) => {
        const items = all.filter((el) => !seen.has(el));
        if (items.length === 0) return;
        items.forEach((el) => seen.add(el));
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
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
      });

      const collect = () => Array.from(root.querySelectorAll<HTMLElement>("[data-rise]"));
      play(collect());
      const observer = new MutationObserver(() => play(collect()));
      observer.observe(root, { childList: true, subtree: true });
      return () => observer.disconnect();
    },
    { scope },
  );

  return (
    <div ref={scope} className={className}>
      {children}
    </div>
  );
}
