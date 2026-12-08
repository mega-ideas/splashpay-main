"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Sparkle } from "@phosphor-icons/react";
import { zekeHref } from "@/lib/zeke/context";
import { cn } from "@/lib/cn";

/**
 * Ask Zeke, at the top right of every screen header (D47): a 42 px accent
 * circle inside a 44 px touch target. It opens /zeke with where it came from,
 * query string included (a Market list or filter, a coin's unit and range),
 * so Zeke's Back returns to exactly that screen and its first suggestion fits.
 */
export function ZekeButton({ className }: { className?: string }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  return (
    <Link
      href={zekeHref(pathname)}
      onClick={(e) => {
        // Screens keep their filters in the address with history.replaceState,
        // so read the live query string at tap time rather than at render.
        const search = window.location.search;
        if (!search || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        router.push(zekeHref(`${pathname}${search}`));
      }}
      aria-label="Ask Zeke"
      className={cn("group grid h-11 w-11 shrink-0 place-items-center rounded-full", className)}
    >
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
