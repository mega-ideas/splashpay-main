"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkle } from "@phosphor-icons/react";
import { zekeHref } from "@/lib/zeke/context";
import { cn } from "@/lib/cn";

/**
 * Ask Zeke, at the top right of every tab header (D47): a 42 px accent circle
 * inside a 44 px touch target. It opens /zeke with where it came from, so
 * Zeke's Back returns here and its first suggestion fits this screen.
 */
export function ZekeButton({ className }: { className?: string }) {
  const pathname = usePathname() ?? "/";
  return (
    <Link href={zekeHref(pathname)} aria-label="Ask Zeke" className={cn("group grid h-11 w-11 shrink-0 place-items-center rounded-full", className)}>
      <span
        className="grid h-[42px] w-[42px] place-items-center rounded-full transition-transform duration-150 group-active:scale-90"
        style={{ background: "var(--accent)", color: "var(--accent-text)" }}
        aria-hidden="true"
      >
        <Sparkle size={20} weight="fill" />
      </span>
    </Link>
  );
}
