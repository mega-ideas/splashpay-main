"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { Cards, ChartLineUp, CreditCard, CurrencyDollar, House, Lightning, Plant, QrCode, SquaresFour } from "@/components/icons";
import { publicConfig } from "@/lib/config";
import { cn } from "@/lib/cn";
import { SHEET_SPRING } from "@/lib/motion";

type Icon = typeof House;
type Mode = "pay" | "trade";
interface Item {
  href: string;
  label: string;
  /** Screen-reader name when the label alone is too short to say what it does. */
  ariaLabel?: string;
  Icon: Icon;
  match: (p: string) => boolean;
  /** Scan: a filled accent circle instead of a bare icon (round 1). */
  hero?: boolean;
}

/** Pay mode: the four things people do most, with Scan lit. Trade sits apart on the right. */
const PAY: Item[] = [
  { href: "/", label: "Home", Icon: House, match: (p) => p === "/" },
  { href: "/scan", label: "Scan", ariaLabel: "Scan to pay", Icon: QrCode, match: (p) => p.startsWith("/scan"), hero: true },
  { href: "/grow", label: "Earn", Icon: Plant, match: (p) => p.startsWith("/grow") },
  { href: "/card", label: "Card", Icon: CreditCard, match: (p) => p.startsWith("/card") },
];

/**
 * Trade mode: Perpetual and Markets; Collect only with its flag. Pay sits
 * apart on the left.
 *
 * With PERPS_ENABLED the first tab IS Perpetual - "Home" was a lobby that only
 * led somewhere else, and Spot already lives in Markets. With the flag off it
 * stays the Trade home it has always been, so nothing changes in round 1.
 */
const TRADE: Item[] = [
  publicConfig.perps
    ? { href: "/trade", label: "Perps", ariaLabel: "Perpetual markets", Icon: Lightning, match: (p) => p === "/trade" || p.startsWith("/trade/perps") }
    : { href: "/trade", label: "Home", Icon: SquaresFour, match: (p) => p === "/trade" || p.startsWith("/trade/perps") },
  { href: "/market", label: "Markets", Icon: ChartLineUp, match: (p) => p.startsWith("/market") },
  { href: "/trade/collectibles", label: "Collect", Icon: Cards, match: (p) => p.startsWith("/trade/collectibles") },
];

/** Earn is a Pay tab (round 1); only Trade and Markets switch the nav to Trade. */
export function isTradeMode(pathname: string) {
  return pathname.startsWith("/trade") || pathname.startsWith("/market");
}

const PILL_STYLE: React.CSSProperties = {
  background: "var(--nav-bg)",
  backdropFilter: "blur(20px) saturate(180%)",
  WebkitBackdropFilter: "blur(20px) saturate(180%)",
  boxShadow: "var(--shadow)",
  borderRadius: 36,
};

/** The pill and the round button trade places with one spring. */
const MORPH = { type: "spring", stiffness: 420, damping: 38, mass: 0.9 } as const;
const EASE = [0.2, 0, 0, 1] as const;

/** One mode's tabs, shown when that mode's shape is the wide pill. */
function Tabs({ items, pathname, mode, reduce }: { items: Item[]; pathname: string; mode: Mode; reduce: boolean }) {
  return (
    <motion.ul
      key="tabs"
      layout="position"
      className="grid h-full w-full min-w-0 items-center px-1.5"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      initial={reduce ? false : { opacity: 0, scale: 0.9, filter: "blur(6px)" }}
      animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
      exit={reduce ? undefined : { opacity: 0, scale: 0.86, filter: "blur(6px)", transition: { duration: 0.12, ease: EASE } }}
      transition={{ duration: 0.28, ease: EASE, delay: reduce ? 0 : 0.1 }}
    >
      {items.map(({ href, label, ariaLabel, Icon, match, hero }, k) => {
        const active = match(pathname);
        return (
          <motion.li
            key={href}
            className="relative min-w-0"
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.26, ease: EASE, delay: reduce ? 0 : 0.12 + k * 0.035 }}
          >
            <Link
              href={href}
              aria-label={ariaLabel}
              aria-current={active ? "page" : undefined}
              className={cn(
                "press nav-tab relative flex h-[58px] flex-col items-center justify-center gap-[3px] text-[10.5px] font-semibold",
                active ? "text-accent" : "text-sub",
              )}
            >
              {active && !hero ? (
                <motion.span
                  layoutId={`nav-active-${mode}`}
                  className="absolute inset-0 rounded-[29px]"
                  style={{ background: "var(--nav-ind)" }}
                  transition={SHEET_SPRING}
                  aria-hidden="true"
                />
              ) : null}
              {hero ? (
                // Scan: a 36 px accent circle with a white filled icon; on /scan a 3 px soft ring marks it active.
                <span
                  className="nav-icon relative grid h-9 w-9 place-items-center rounded-full"
                  style={{ background: "var(--accent)", color: "var(--btn-primary-text)", boxShadow: active ? "0 0 0 3px var(--accent-soft)" : undefined }}
                  aria-hidden="true"
                >
                  <Icon size={20} weight="fill" />
                </span>
              ) : (
                <Icon size={24} weight={active ? "fill" : "regular"} className="nav-icon relative" aria-hidden="true" />
              )}
              <span className="relative max-w-full truncate px-0.5">{label}</span>
            </Link>
          </motion.li>
        );
      })}
    </motion.ul>
  );
}

/** The round button that switches to the other mode. */
function ModeButton({ to, onGo, reduce }: { to: Mode; onGo: () => void; reduce: boolean }) {
  const Icon = to === "trade" ? ChartLineUp : CurrencyDollar;
  return (
    <motion.div
      key="mode"
      layout="position"
      className="h-full w-full"
      initial={reduce ? false : { opacity: 0, scale: 0.6, rotate: to === "trade" ? 30 : -30 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      exit={reduce ? undefined : { opacity: 0, scale: 0.6, transition: { duration: 0.1, ease: EASE } }}
      transition={{ type: "spring", stiffness: 520, damping: 30, delay: reduce ? 0 : 0.08 }}
    >
      <Link
        href={to === "trade" ? "/trade" : "/"}
        onClick={onGo}
        className="press mode-btn flex h-full w-full flex-col items-center justify-center gap-[3px] rounded-full text-[10.5px] font-semibold text-ink"
        aria-label={to === "trade" ? "Switch to Trade" : "Switch to Pay"}
      >
        <span className="mode-btn-tile grid h-7 w-7 place-items-center rounded-[9px]" aria-hidden="true">
          <Icon size={17} weight="fill" />
        </span>
        <span>{to === "trade" ? "Trade" : "Pay"}</span>
      </Link>
    </motion.div>
  );
}

/**
 * Floating nav in two modes, like two accounts in one app. Pay: Home, Scan,
 * Earn, Card, with a round Trade button on the right. Trade: a round Pay
 * button on the left, then Home and Markets (Collect only with its flag).
 * Recipients and Assets left the nav in round 1: Recipients sits at the top
 * of Send and in More; the Home balance opens Assets.
 *
 * Both modes are always on screen as two shapes. Switching morphs them: the
 * wide pill shrinks into the round button on its side while the round button
 * grows into the pill, with the tabs fading in once there's room. The switch
 * starts on tap, before the new page loads. Reduced motion: instant.
 */
export function BottomNav({ collect = false }: { collect?: boolean }) {
  const pathname = usePathname() ?? "/";
  // Collect shows only with COLLECT_ENABLED (round 1).
  const trade = collect ? TRADE : TRADE.filter((t) => t.href !== "/trade/collectibles");
  const reduce = useReducedMotion() ?? false;
  const routeMode: Mode = isTradeMode(pathname) ? "trade" : "pay";
  // A tap switches at once; once the route changes, the route decides again.
  const [pending, setPending] = useState<{ mode: Mode; from: string } | null>(null);
  const mode = pending && pending.from === pathname ? pending.mode : routeMode;

  const shape = (m: Mode) => {
    const wide = mode === m;
    return (
      <motion.div
        layout
        transition={reduce ? { duration: 0 } : MORPH}
        className={cn("relative h-[72px] overflow-hidden", wide ? "min-w-0 flex-1" : "w-[72px] shrink-0")}
        style={PILL_STYLE}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {wide ? (
            <Tabs items={m === "pay" ? PAY : trade} pathname={pathname} mode={m} reduce={reduce} />
          ) : (
            <ModeButton to={m} onGo={() => setPending({ mode: m, from: pathname })} reduce={reduce} />
          )}
        </AnimatePresence>
      </motion.div>
    );
  };

  return (
    <nav
      aria-label={mode === "trade" ? "Trade" : "Main"}
      className="bottom-nav fixed inset-x-0 bottom-[calc(22px+env(safe-area-inset-bottom))] z-40 mx-auto w-full max-w-[440px] px-[14px]"
    >
      {/* A fade behind the nav, so page text never shows between the pill and the round button.
          It's positioned with a z-index, so the pills need one too (z-10) or the fade paints over
          them: pointer events still pass through and every box test passes, but nothing shows. */}
      <div
        data-nav-fade
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-0"
        style={{ height: "calc(130px + env(safe-area-inset-bottom))", background: "linear-gradient(to top, var(--bg-base) 58%, transparent)" }}
      />
      <LayoutGroup>
        <div data-nav-pills className="relative z-10 flex items-center gap-2">
          {shape("pay")}
          {shape("trade")}
        </div>
      </LayoutGroup>
    </nav>
  );
}
