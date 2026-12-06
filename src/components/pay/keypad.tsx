"use client";

import { motion } from "motion/react";
import { Backspace } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { applyKey } from "@/lib/amount-entry";

export { amountToSen } from "@/lib/amount-entry";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"];

/**
 * The number pad from G12 / K12. Big targets, a quick press dip, no animation
 * under reduced motion. Keys are 46 px tall on short screens (iPhone SE,
 * Display Zoom) so the pad clears the Review button; never under 44 px.
 */
export function Keypad({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <GlassCard strong className="grid grid-cols-3 gap-1 p-2" role="group" aria-label="Amount keypad">
      {KEYS.map((k) => (
        <motion.button
          key={k}
          type="button"
          whileTap={{ scale: 0.92 }}
          transition={{ duration: 0.12 }}
          onClick={() => onChange(applyKey(value, k))}
          className="grid min-h-[52px] place-items-center [@media(max-height:740px)]:min-h-[46px] rounded-2xl text-[24px] font-normal tabular hover:bg-[var(--chip-neutral-bg)]"
          aria-label={k === "back" ? "Delete" : k === "." ? "Decimal point" : k}
        >
          {k === "back" ? <Backspace size={24} /> : k}
        </motion.button>
      ))}
    </GlassCard>
  );
}
