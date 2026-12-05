"use client";

import { motion } from "motion/react";
import { VS, VS_LABEL, type Vs } from "@/lib/market";
import { SHEET_SPRING } from "@/lib/motion";
import { cn } from "@/lib/cn";

const UNITS: Array<{ vs: Vs; label: string }> = VS.map((vs) => ({ vs, label: VS_LABEL[vs] }));

/** RM / US$ / Rp switch for Market prices. Display only: wallet balances stay in RM. */
export function UnitToggle({ value, onChange }: { value: Vs; onChange: (v: Vs) => void }) {
  return (
    <div role="radiogroup" aria-label="Show prices in" className="relative flex rounded-full p-1" style={{ background: "var(--chip-neutral-bg)" }}>
      {UNITS.map((u) => (
        <button
          key={u.vs}
          type="button"
          role="radio"
          aria-checked={value === u.vs}
          onClick={() => onChange(u.vs)}
          className={cn("relative min-h-11 min-w-11 rounded-full px-2.5 text-[13px] font-bold", value === u.vs ? "text-[var(--btn-primary-text)]" : "text-ink")}
        >
          {value === u.vs ? <motion.span layoutId="market-unit-pill" className="btn-primary absolute inset-0 rounded-full" transition={SHEET_SPRING} /> : null}
          <span className="relative">{u.label}</span>
        </button>
      ))}
    </div>
  );
}
