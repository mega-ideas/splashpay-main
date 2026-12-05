"use client";

import { motion, useReducedMotion } from "motion/react";
import { chartGeometry, formatPrice, type Trend, type Vs } from "@/lib/market";
import { EASE } from "@/lib/motion";

const W = 340;
const H = 168;
const PAD = 26;

function clampPct(f: number) {
  return `${Math.min(82, Math.max(18, f * 100))}%`;
}

/**
 * Price chart drawn as our own SVG path (no chart library). The line draws
 * in once; reduced motion shows it straight away. High and low sit at the
 * points where they happened.
 */
export function PriceChart({ values, vs, trend, label }: { values: number[]; vs: Vs; trend: Trend; label: string }) {
  const reduce = useReducedMotion();
  const g = chartGeometry(values, W, H, PAD);
  if (!g) {
    return (
      <div className="grid h-[168px] place-items-center rounded-2xl text-[14px] text-sub" style={{ background: "var(--surface-2)" }}>
        No chart from CoinGecko right now.
      </div>
    );
  }
  const tone = trend === "up" ? "text-green" : trend === "down" ? "text-red" : "text-teal";
  return (
    <div className={`relative ${tone}`}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-[168px] w-full" role="img" aria-label={label}>
        <path d={g.area} fill="currentColor" opacity={0.07} />
        <motion.path
          key={g.line}
          d={g.line}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          initial={reduce ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.9, ease: EASE.signature }}
        />
      </svg>
      <span
        className="tabular pointer-events-none absolute top-0 -translate-x-1/2 text-[12px] font-semibold text-sub"
        style={{ left: clampPct(g.maxX) }}
      >
        <span className="sr-only">High </span>
        {formatPrice(g.max, vs)}
      </span>
      <span
        className="tabular pointer-events-none absolute bottom-0 -translate-x-1/2 text-[12px] font-semibold text-sub"
        style={{ left: clampPct(g.minX) }}
      >
        <span className="sr-only">Low </span>
        {formatPrice(g.min, vs)}
      </span>
    </div>
  );
}
