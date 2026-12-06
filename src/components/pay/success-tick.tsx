"use client";

import { motion } from "motion/react";
import { Check } from "@phosphor-icons/react";
import { POP_SPRING } from "@/lib/motion";

/** The paid tick: a flat tinted circle that springs in, then the check pops. */
export function SuccessTick({ tone = "green" }: { tone?: "green" | "violet" | "blue" }) {
  return (
    <motion.span
      className={`orb orb-${tone} orb-round h-24 w-24`}
      initial={{ scale: 0.5, opacity: 0 }}
      animate={{ scale: 1, opacity: 1, transition: POP_SPRING }}
    >
      <motion.span initial={{ scale: 0 }} animate={{ scale: 1, transition: { ...POP_SPRING, delay: 0.12 } }}>
        <Check size={40} weight="bold" />
      </motion.span>
    </motion.span>
  );
}
