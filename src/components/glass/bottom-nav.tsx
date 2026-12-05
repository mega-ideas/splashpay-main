"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { House, ChartLineUp, Plant, Sparkle, Scan } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { SHEET_SPRING } from "@/lib/motion";

const ITEMS = [
  { href: "/", label: "Home", Icon: House, match: (p: string) => p === "/" },
  { href: "/market", label: "Market", Icon: ChartLineUp, match: (p: string) => p.startsWith("/market") },
  { href: "/scan", label: "Scan", Icon: Scan, match: (p: string) => p.startsWith("/scan"), center: true },
  { href: "/grow", label: "Grow", Icon: Plant, match: (p: string) => p.startsWith("/grow") },
  { href: "/zeke", label: "Zeke", Icon: Sparkle, match: (p: string) => p.startsWith("/zeke") },
] as const;

/**
 * Solid bar with five items and the big gold Scan button rising out of the middle.
 * The active item's dark pill slides between items (Motion layoutId).
 */
export function BottomNav() {
  const pathname = usePathname() ?? "/";

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[440px] px-4 pb-[calc(12px+env(safe-area-inset-bottom))]"
    >
      <ul className="glass flex h-[68px] items-center justify-between px-2.5" style={{ borderRadius: 999 }}>
        {ITEMS.map((item) => {
          const active = item.match(pathname);
          const { Icon } = item;
          if ("center" in item && item.center) {
            return (
              // The Scan button is a bigger gold circle that rises out of the
              // bar. Its ring is the page colour, so it reads as cut out of the
              // bar: flat, with no shadow or glow (Calm solid).
              <li key={item.href} className="relative h-[68px] w-[76px]">
                <Link
                  href={item.href}
                  aria-label="Scan a QR"
                  aria-current={active ? "page" : undefined}
                  className="press orb orb-accent absolute bottom-[14px] left-1/2 flex h-[76px] w-[76px] -translate-x-1/2 items-center justify-center"
                  style={{ boxShadow: "0 0 0 6px var(--bg-base)" }}
                >
                  <Icon size={34} weight="bold" />
                </Link>
              </li>
            );
          }
          return (
            <li key={item.href} className="relative">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                className={cn(
                  "press relative flex h-12 min-w-12 items-center justify-center gap-2 rounded-full px-3.5 text-[15px] font-semibold",
                  active ? "text-[var(--btn-primary-text)]" : "text-ink",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="nav-active"
                    className="btn-primary absolute inset-0 rounded-full"
                    transition={SHEET_SPRING}
                    aria-hidden="true"
                  />
                ) : null}
                <Icon size={22} weight={active ? "fill" : "regular"} className="relative" />
                {active ? <span className="relative">{item.label}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
