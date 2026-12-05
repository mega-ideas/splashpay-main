"use client";

import { useRef } from "react";
import { motion } from "motion/react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { Check } from "@phosphor-icons/react";
import { POP_SPRING } from "@/lib/motion";

/** The paid tick: spring pop plus one soft GSAP glow pulse (off under reduced motion). */
export function SuccessTick({ tone = "green" }: { tone?: "green" | "violet" | "blue" }) {
  const glow = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(glow.current, { scale: 0.6, opacity: 0.75 }, { scale: 1.8, opacity: 0, duration: 1.4, ease: "power2.out", delay: 0.15 });
      });
      return () => mm.revert();
    },
    { scope: glow },
  );
  return (
    <div className="relative grid place-items-center">
      <div ref={glow} className="absolute h-28 w-28 rounded-full" style={{ background: `var(--orb-${tone})`, filter: "blur(18px)", opacity: 0 }} aria-hidden="true" />
      <motion.span className={`orb orb-${tone} relative h-24 w-24`} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1, transition: POP_SPRING }}>
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/90" style={{ color: tone === "green" ? "#15925f" : tone === "violet" ? "#5b3fd0" : "#2a5bd7" }}>
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1, transition: { ...POP_SPRING, delay: 0.12 } }}>
            <Check size={28} weight="bold" />
          </motion.span>
        </span>
      </motion.span>
    </div>
  );
}
