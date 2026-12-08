"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Cards, ChartLineUp, CreditCard, CurrencyDollar, House, Plant, SquaresFour, Users, Wallet } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { SHEET_SPRING } from "@/lib/motion";

type Icon = typeof House;
interface Item {
  href: string;
  label: string;
  Icon: Icon;
  match: (p: string) => boolean;
}

/** Pay mode: everyday money. Trade sits apart on the right. */
const PAY: Item[] = [
  { href: "/", label: "Home", Icon: House, match: (p) => p === "/" },
  {
    href: "/card",
    label: "Card",
    Icon: CreditCard,
    match: (p) => p.startsWith("/card"),
  },
  {
    href: "/recipients",
    label: "Recipients",
    Icon: Users,
    match: (p) => p.startsWith("/recipients"),
  },
  {
    href: "/assets",
    label: "Assets",
    Icon: Wallet,
    match: (p) => p.startsWith("/assets"),
  },
];

/** Trade mode: markets, collectibles and Earn. Pay sits apart on the left. */
const TRADE: Item[] = [
  {
    href: "/trade",
    label: "Home",
    Icon: SquaresFour,
    match: (p) => p === "/trade",
  },
  {
    href: "/market",
    label: "Trade",
    Icon: ChartLineUp,
    match: (p) => p.startsWith("/market") || p.startsWith("/trade/perps"),
  },
  {
    href: "/trade/collectibles",
    label: "Collect",
    Icon: Cards,
    match: (p) => p.startsWith("/trade/collectibles"),
  },
  {
    href: "/grow",
    label: "Earn",
    Icon: Plant,
    match: (p) => p.startsWith("/grow"),
  },
];

export function isTradeMode(pathname: string) {
  return pathname.startsWith("/trade") || pathname.startsWith("/market") || pathname.startsWith("/grow");
}

const PILL_STYLE: React.CSSProperties = {
  background: "var(--nav-bg)",
  backdropFilter: "blur(20px) saturate(180%)",
  WebkitBackdropFilter: "blur(20px) saturate(180%)",
  boxShadow: "var(--shadow)",
};

/** The round button that switches between Pay and Trade. */
function ModeButton({ href, label, Icon, to }: { href: string; label: string; Icon: Icon; to: "trade" | "pay" }) {
  return (
    <Link
      href={href}
      className="press flex h-[72px] w-[72px] shrink-0 flex-col items-center justify-center gap-[3px] rounded-full text-[10.5px] font-semibold text-ink"
      style={PILL_STYLE}
      aria-label={to === "trade" ? "Switch to Trade" : "Switch to Pay"}
    >
      <span
        className="grid h-7 w-7 place-items-center rounded-[9px]"
        style={{
          background: "var(--btn-primary)",
          color: "var(--btn-primary-text)",
        }}
        aria-hidden="true"
      >
        <Icon size={17} weight="bold" />
      </span>
      <span>{label}</span>
    </Link>
  );
}

/**
 * Floating nav in two modes, like two accounts in one app. Pay: Home, Card,
 * Recipients, Assets, with Trade on the right. Trade: Home, Trade,
 * Collectibles, Earn, with Pay on the left. The active item's indicator
 * slides (Motion layoutId); switching mode slides the pill across.
 */
export function BottomNav() {
  const pathname = usePathname() ?? "/";
  const trade = isTradeMode(pathname);
  const items = trade ? TRADE : PAY;
  const reduce = useReducedMotion();
  const offset = reduce ? 0 : trade ? 24 : -24;

  return (
    <nav aria-label={trade ? "Trade" : "Main"} className="fixed inset-x-0 bottom-[calc(22px+env(safe-area-inset-bottom))] z-40 mx-auto w-full max-w-[440px] px-[14px]">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={trade ? "trade" : "pay"}
          className={cn("flex items-center gap-2", trade && "flex-row-reverse")}
          initial={{ opacity: 0, x: offset }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -offset }}
          transition={{ duration: reduce ? 0 : 0.18, ease: [0.2, 0, 0, 1] }}
        >
          <ul className="grid h-[72px] min-w-0 flex-1 grid-cols-4 items-center rounded-[36px] px-1.5" style={PILL_STYLE}>
            {items.map(({ href, label, Icon, match }) => {
              const active = match(pathname);
              return (
                <li key={href} className="relative min-w-0">
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "press relative flex h-[58px] flex-col items-center justify-center gap-[3px] text-[10.5px] font-semibold",
                      active ? "text-accent" : "text-sub",
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId={`nav-active-${trade ? "t" : "p"}`}
                        className="absolute inset-0 rounded-[29px]"
                        style={{ background: "var(--nav-ind)" }}
                        transition={SHEET_SPRING}
                        aria-hidden="true"
                      />
                    ) : null}
                    <Icon size={24} weight={active ? "fill" : "regular"} className="relative" aria-hidden="true" />
                    <span className="relative max-w-full truncate px-0.5">{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {trade ? <ModeButton href="/" label="Pay" Icon={CurrencyDollar} to="pay" /> : <ModeButton href="/trade" label="Trade" Icon={ChartLineUp} to="trade" />}
        </motion.div>
      </AnimatePresence>
    </nav>
  );
}
