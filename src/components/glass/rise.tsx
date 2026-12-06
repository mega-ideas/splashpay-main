"use client";

import { useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { GSAP_EASE, RISE } from "@/lib/motion";

/** True once the CSS fail-safe fade has started or finished on this item. */
function failsafeShown(el: HTMLElement): boolean {
  if (typeof el.getAnimations !== "function") return false;
  return el.getAnimations().some((a) => {
    if (!(a instanceof CSSAnimation) || a.animationName !== "rise-failsafe") return false;
    const t = a.currentTime;
    // The fade starts after its 1.5 s delay (see globals.css).
    return typeof t === "number" && t >= 1500;
  });
}

/**
 * The one entrance pattern: every [data-rise] child rises 16 px and fades in,
 * 0.6 s, 60 ms apart, hero first (document order). Under reduced motion the
 * items are simply shown. Items start hidden only via `.js [data-rise]` in
 * CSS, and only for 1.5 s: if hydration is slower, a CSS fail-safe shows
 * them and they stay shown, so no screen is left blank.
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
        const fresh = all.filter((el) => !seen.has(el));
        if (fresh.length === 0) return;
        fresh.forEach((el) => seen.add(el));
        // Items the CSS fail-safe already showed (hydration was slow) stay
        // shown: rising them now would hide them again for a moment.
        const shown = fresh.filter(failsafeShown);
        const items = fresh.filter((el) => !shown.includes(el));
        // data-risen drops the CSS hide rule; GSAP's inline opacity takes
        // over in the same frame, so nothing flashes.
        fresh.forEach((el) => el.setAttribute("data-risen", ""));
        if (shown.length > 0) gsap.set(shown, { opacity: 1 });
        if (items.length === 0) return;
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
