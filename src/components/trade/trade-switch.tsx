"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { SHEET_SPRING } from "@/lib/motion";
import { cn } from "@/lib/cn";

/**
 * Spot on the left (no leverage, Shariah screening per coin), Perpetual on the
 * right (leverage, not Shariah-compliant). Always at the top of Trade.
 */
export function TradeSwitch({ active }: { active: "spot" | "perps" }) {
  const items = [
    { key: "spot", href: "/market", title: "Spot", sub: "Shariah screening" },
    {
      key: "perps",
      href: "/trade/perps",
      title: "Perpetual",
      sub: "Not Shariah-compliant",
    },
  ] as const;
  return (
    <nav data-rise aria-label="Spot or perpetual" className="grid grid-cols-2 gap-1 rounded-[22px] p-1" style={{ background: "var(--well-strong)" }}>
      {items.map((it) => {
        const on = it.key === active;
        return (
          <Link
            key={it.key}
            href={it.href}
            aria-current={on ? "page" : undefined}
            className="press relative flex min-h-14 flex-col items-center justify-center rounded-[18px] px-2"
          >
            {on ? (
              <motion.span
                layoutId="trade-switch"
                className="absolute inset-0 rounded-[18px]"
                style={{
                  background: "var(--surface)",
                  boxShadow: "var(--shadow)",
                }}
                transition={SHEET_SPRING}
              />
            ) : null}
            <span className={cn("relative text-[15px] font-bold", on ? "text-ink" : "text-sub")}>{it.title}</span>
            <span className={cn("relative text-[11.5px] font-semibold", it.key === "spot" ? "text-green" : "text-red")}>{it.sub}</span>
          </Link>
        );
      })}
    </nav>
  );
}
