"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, LayoutGroup, motion, useMotionValue, useReducedMotion, type PanInfo } from "motion/react";
import { Cards, ChartLineUp, CreditCard, House, Lightning, Plant, QrCode, SquaresFour } from "@/components/icons";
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
  /**
   * The drawn icon in `public/nav`, where one exists (14 Dec). Phosphor stays
   * on `Icon` as the fallback for anything not drawn - Collect, and the
   * flag-off Trade home - so the bar never has a hole in it.
   */
  img?: string;
  match: (p: string) => boolean;
  /** Scan: a filled accent circle instead of a bare icon (round 1). */
  hero?: boolean;
}

/**
 * The drawn set is one visual language: frosted blue-violet glass with a
 * single amber accent, each icon trimmed to the same optical size at build
 * time. They carry their own colour, so an active tab is marked by the
 * indicator pill and the accent label rather than by a heavier glyph - which
 * is what `aria-current` says anyway, and what the pill already did.
 */
const NAV_ICON = 26;

/** Pay mode: the four things people do most, with Scan lit. Trade sits apart on the right. */
const PAY: Item[] = [
  { href: "/", label: "Home", Icon: House, img: "/nav/nav-home.png", match: (p) => p === "/" },
  { href: "/scan", label: "Scan", ariaLabel: "Scan to pay", Icon: QrCode, img: "/nav/nav-scan.png", match: (p) => p.startsWith("/scan"), hero: true },
  { href: "/grow", label: "Earn", Icon: Plant, img: "/nav/nav-earn.png", match: (p) => p.startsWith("/grow") },
  { href: "/card", label: "Card", Icon: CreditCard, img: "/nav/nav-card.png", match: (p) => p.startsWith("/card") },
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
    ? { href: "/trade", label: "Perps", ariaLabel: "Perpetual markets", Icon: Lightning, img: "/nav/nav-perps.png", match: (p) => p === "/trade" || p.startsWith("/trade/perps") }
    : { href: "/trade", label: "Home", Icon: SquaresFour, match: (p) => p === "/trade" || p.startsWith("/trade/perps") },
  { href: "/market", label: "Markets", Icon: ChartLineUp, img: "/nav/nav-markets.png", match: (p) => p.startsWith("/market") },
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
/** Past this much drag, or this fast, the swipe counts (14 Dec). */
const SWIPE_PX = 44;
const SWIPE_VELOCITY = 420;
/** How far the bubble leans toward the finger before it commits. */
const NUDGE_MAX = 14;

function Tabs({ items, pathname, mode, reduce }: { items: Item[]; pathname: string; mode: Mode; reduce: boolean }) {
  const router = useRouter();
  // The bubble leans toward the finger while the swipe is in progress, then
  // goes back to 0 before the shared-layout animation moves it for real -
  // the two both write transform, so they take turns rather than fight.
  const nudge = useMotionValue(0);
  const at = items.findIndex((i) => i.match(pathname));

  /** Drag right pushes the bubble right: you are moving the selector, not the page under it. */
  const step = (dir: 1 | -1) => {
    if (at < 0) return;
    const next = items[at + dir];
    if (next) router.push(next.href);
  };

  const onPan = (_: unknown, info: PanInfo) => {
    if (reduce) return;
    // Square-rooted, so the bubble gives a little at first and then resists.
    const d = info.offset.x;
    nudge.set(Math.sign(d) * Math.min(NUDGE_MAX, Math.sqrt(Math.abs(d)) * 2.4));
  };

  const onPanEnd = (_: unknown, info: PanInfo) => {
    nudge.set(0);
    const far = Math.abs(info.offset.x) > SWIPE_PX;
    const fast = Math.abs(info.velocity.x) > SWIPE_VELOCITY;
    if (far || fast) step(info.offset.x > 0 ? 1 : -1);
  };

  return (
    <motion.ul
      key="tabs"
      layout="position"
      onPan={onPan}
      onPanEnd={onPanEnd}
      className="grid h-full w-full min-w-0 items-center px-1.5"
      // pan-y: the swipe is ours, the page's own vertical scroll is not.
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, touchAction: "pan-y" }}
      initial={reduce ? false : { opacity: 0, scale: 0.9, filter: "blur(6px)" }}
      animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
      exit={reduce ? undefined : { opacity: 0, scale: 0.86, filter: "blur(6px)", transition: { duration: 0.12, ease: EASE } }}
      transition={{ duration: 0.28, ease: EASE, delay: reduce ? 0 : 0.1 }}
    >
      {items.map(({ href, label, ariaLabel, Icon, img, match, hero }, k) => {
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
              // An anchor is draggable by default, and a native link drag
              // swallows the pointer moves the swipe is made of - so the
              // gesture died on a mouse and only worked between the tabs.
              draggable={false}
              className={cn(
                "press nav-tab relative flex h-[58px] flex-col select-none items-center justify-center gap-[3px] text-[10.5px] font-semibold",
                active ? "text-accent" : "text-sub",
              )}
            >
              {active && !hero ? (
                <motion.span
                  layoutId={`nav-active-${mode}`}
                  className="absolute inset-0 rounded-[29px]"
                  style={{ background: "var(--nav-ind)", x: reduce ? 0 : nudge }}
                  transition={reduce ? { duration: 0 } : SHEET_SPRING}
                  aria-hidden="true"
                />
              ) : null}
              {hero ? (
                // Scan: a 36 px chip, still the one raised thing in the bar;
                // on /scan a 3 px ring marks it active.
                //
                // The fill is --accent-soft, not solid --accent, because the
                // drawn icon is blue-violet glass: on a solid accent circle
                // the brackets disappear into the blue and only the amber bar
                // survives. Soft accent gives the glass something to read
                // against and keeps Scan in the accent family in both schemes
                // - pale blue in light, deep navy in dark. The active ring
                // goes solid for the same reason: a soft ring on a soft chip
                // is no ring at all. Five fills were compared on the real nav
                // surface; design/round2/scan-hero-options.png is that sheet.
                <span
                  className="nav-icon relative grid h-9 w-9 place-items-center rounded-full"
                  style={{ background: "var(--accent-soft)", boxShadow: active ? "0 0 0 3px var(--accent)" : undefined }}
                  aria-hidden="true"
                >
                  {img ? <Image src={img} alt="" width={NAV_ICON} height={NAV_ICON} className="h-6 w-6" /> : <Icon size={20} weight="fill" />}
                </span>
              ) : (
                img ? (
                  <Image src={img} alt="" width={NAV_ICON} height={NAV_ICON} className="nav-icon relative h-[26px] w-[26px]" aria-hidden="true" />
                ) : (
                  <Icon size={24} weight={active ? "fill" : "regular"} className="nav-icon relative" aria-hidden="true" />
                )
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
  const img = to === "trade" ? "/nav/nav-trade.png" : "/nav/nav-pay.png";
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
        <span className="mode-btn-art grid h-7 w-7 place-items-center" aria-hidden="true">
          <Image src={img} alt="" width={NAV_ICON} height={NAV_ICON} className="h-7 w-7" />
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
 *
 * The bar can also be swiped (14 Dec). Drag across the tabs and the bubble
 * leans toward your thumb, then settles on the next tab along - you are
 * pushing the selector, so dragging right goes right, which is the opposite
 * of dragging a page under a fixed marker. It stops at both ends rather than
 * wrapping, because a nav that loops puts Card next to Home. A short drag is
 * a hesitation and does nothing. Under reduced motion the lean is skipped and
 * the bubble simply appears on the new tab; the swipe itself still works,
 * because it is a way to move around and not an effect.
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
