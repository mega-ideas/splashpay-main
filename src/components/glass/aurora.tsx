"use client";

import { useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { GSAP_EASE } from "@/lib/motion";

/**
 * The page glow behind every glass surface. Ambient layer: a slow sine drift
 * (20 s per leg) so the blur always has something alive under it. Transform
 * only, so it stays on the compositor. Off under reduced motion.
 */
export function Aurora() {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.to(ref.current, {
          xPercent: 3,
          yPercent: -2,
          scale: 1.06,
          rotation: 2,
          duration: 20,
          ease: GSAP_EASE.drift,
          repeat: -1,
          yoyo: true,
        });
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  return <div ref={ref} className="aurora" aria-hidden="true" />;
}
