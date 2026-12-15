"use client";

import Link from "next/link";
import { ClockCounterClockwise } from "@/components/icons";
import { cn } from "@/lib/cn";

/**
 * Activity, at the top right of every tab header, immediately left of Ask Zeke
 * (15 Dec).
 *
 * It used to be a row in More and a link off Home, which made "what just
 * happened to my money" something you had to go looking for. In the wallets
 * this app is measured against it is one tap from wherever you are, so it
 * moved up here and sits beside Zeke as the other thing you reach for without
 * thinking.
 *
 * Quiet on purpose: a --surface circle, not an accent one. Zeke is the single
 * accent circle in the header, and two accent circles side by side would make
 * neither of them the thing you notice.
 */
export function ActivityButton({ className }: { className?: string }) {
  return (
    <Link
      href="/history"
      aria-label="Activity"
      className={cn("group grid h-11 w-11 shrink-0 place-items-center rounded-full", className)}
    >
      <span
        className="grid h-[42px] w-[42px] place-items-center rounded-full transition-transform duration-150 group-active:scale-90"
        style={{ background: "var(--surface)", color: "var(--text)" }}
        aria-hidden="true"
      >
        <ClockCounterClockwise size={20} weight="fill" />
      </span>
    </Link>
  );
}
