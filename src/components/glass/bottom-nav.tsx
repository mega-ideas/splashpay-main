"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { ChartLineUp, CreditCard, House, Plant, Scan } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { SHEET_SPRING } from "@/lib/motion";

const ITEMS = [
  { href: "/", label: "Home", Icon: House, match: (p: string) => p === "/" },
  { href: "/grow", label: "Grow", Icon: Plant, match: (p: string) => p.startsWith("/grow") },
  { href: "/scan", label: "Scan", Icon: Scan, match: (p: string) => p.startsWith("/scan") },
  { href: "/card", label: "Card", Icon: CreditCard, match: (p: string) => p.startsWith("/card") },
  { href: "/market", label: "Market", Icon: ChartLineUp, match: (p: string) => p.startsWith("/market") },
] as const;

/**
 * Floating nav pill (D48): five equal items, icon above label. The active
 * item's indicator pill slides between items (Motion layoutId); the active
 * icon is filled.
 */
export function BottomNav() {
  const pathname = usePathname() ?? "/";

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-[calc(22px+env(safe-area-inset-bottom))] z-40 mx-auto w-full max-w-[440px] px-[14px]"
    >
      <ul
        className="grid h-[72px] grid-cols-5 items-center rounded-[36px] px-1.5"
        style={{
          background: "var(--nav-bg)",
          backdropFilter: "blur(20px) saturate(180%)",
          WebkitBackdropFilter: "blur(20px) saturate(180%)",
          boxShadow: "var(--shadow)",
        }}
      >
        {ITEMS.map(({ href, label, Icon, match }) => {
          const active = match(pathname);
          return (
            <li key={href} className="relative">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "press relative flex h-[58px] flex-col items-center justify-center gap-[3px] text-[10.5px] font-semibold",
                  active ? "text-ink" : "text-sub",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="nav-active"
                    className="absolute inset-0 rounded-[29px]"
                    style={{ background: "var(--nav-ind)" }}
                    transition={SHEET_SPRING}
                    aria-hidden="true"
                  />
                ) : null}
                <Icon size={24} weight={active ? "fill" : "regular"} className="relative" aria-hidden="true" />
                <span className="relative">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
