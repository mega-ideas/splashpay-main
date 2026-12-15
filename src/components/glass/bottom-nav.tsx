"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { motion, useMotionValue, useReducedMotion, type PanInfo } from "motion/react";
import { ChartLineUp, CreditCard, House, Plant, QrCode } from "@/components/icons";
import { cn } from "@/lib/cn";
import { SHEET_SPRING } from "@/lib/motion";

type Icon = typeof House;
interface Item {
  href: string;
  label: string;
  /** Screen-reader name when the label alone is too short to say what it does. */
  ariaLabel?: string;
  Icon: Icon;
  /**
   * The drawn icon in `public/nav`. Phosphor stays on `Icon` as the fallback
   * for anything not drawn, so the bar never has a hole in it.
   */
  img?: string;
  match: (p: string) => boolean;
  /** Scan: a lit chip instead of a bare icon, because it is the cafe hero. */
  hero?: boolean;
}

/**
 * The drawn set is one visual language, each icon trimmed to the same optical
 * size at build time. They carry their own colour, so an active tab is marked
 * by the indicator and the accent label rather than by a heavier glyph.
 */
const NAV_ICON = 26;

/**
 * Five flat tabs, Scan lit in the middle (15 Dec).
 *
 * This replaces the two-mode bar - Pay with Trade sitting apart, and a second
 * Trade bar you reached by tapping it. Two bars meant the second one was
 * somewhere most people never went, and the mode you were in was a piece of
 * state the bar had to explain before it could navigate. Markets earns the
 * slot the mode button held; Trade and Collect keep their own entries in More,
 * which is where everything the app can do already lives.
 *
 * Profile left the bar at the same time: it sits on the avatar at the top left
 * of each tab header, the way a wallet usually does it.
 */
export const TABS: Item[] = [
  { href: "/", label: "Home", Icon: House, img: "/nav/nav-home.png", match: (p) => p === "/" },
  { href: "/market", label: "Market", Icon: ChartLineUp, img: "/nav/nav-markets.png", match: (p) => p.startsWith("/market") },
  { href: "/scan", label: "Scan", ariaLabel: "Scan to pay", Icon: QrCode, img: "/nav/nav-scan.png", match: (p) => p.startsWith("/scan"), hero: true },
  { href: "/grow", label: "Earn", Icon: Plant, img: "/nav/nav-earn.png", match: (p) => p.startsWith("/grow") },
  { href: "/card", label: "Card", Icon: CreditCard, img: "/nav/nav-card.png", match: (p) => p.startsWith("/card") },
];

const EASE = [0.2, 0, 0, 1] as const;

/** Past this much drag, or this fast, the swipe counts. */
const SWIPE_PX = 44;
const SWIPE_VELOCITY = 420;
/** How far the bubble leans toward the finger before it commits. */
const NUDGE_MAX = 14;

/**
 * The bar. One shape, white, with a hairline: on a white page a translucent
 * pill had nothing to separate itself from, so the blur went and the edge
 * came back.
 *
 * It can be swiped. Drag across the tabs and the bubble leans toward your
 * thumb, then settles on the next tab along - you are pushing the selector, so
 * dragging right goes right, which is the opposite of dragging a page under a
 * fixed marker. It stops at both ends rather than wrapping, because a nav that
 * loops puts Card next to Home. A short drag is a hesitation and does nothing.
 * Under reduced motion the lean is skipped and the bubble simply appears on
 * the new tab; the swipe itself still works, because it is a way to move
 * around and not an effect.
 */
export function BottomNav() {
  const pathname = usePathname() ?? "/";
  const reduce = useReducedMotion() ?? false;
  const router = useRouter();
  // The bubble leans toward the finger while the swipe is in progress, then
  // goes back to 0 before the shared-layout animation moves it for real - the
  // two both write transform, so they take turns rather than fight.
  const nudge = useMotionValue(0);
  const at = TABS.findIndex((i) => i.match(pathname));

  const onPan = (_: unknown, info: PanInfo) => {
    if (reduce) return;
    // Square-rooted, so the bubble gives a little at first and then resists.
    const d = info.offset.x;
    nudge.set(Math.sign(d) * Math.min(NUDGE_MAX, Math.sqrt(Math.abs(d)) * 2.4));
  };

  const onPanEnd = (_: unknown, info: PanInfo) => {
    nudge.set(0);
    if (at < 0) return;
    const far = Math.abs(info.offset.x) > SWIPE_PX;
    const fast = Math.abs(info.velocity.x) > SWIPE_VELOCITY;
    if (!far && !fast) return;
    const next = TABS[at + (info.offset.x > 0 ? 1 : -1)];
    if (next) router.push(next.href);
  };

  return (
    <nav
      aria-label="Main"
      className="bottom-nav fixed inset-x-0 bottom-[calc(22px+env(safe-area-inset-bottom))] z-40 mx-auto w-full max-w-[440px] px-[14px]"
    >
      {/* A fade behind the bar, so page text never shows under it as it
          scrolls past. It's positioned with a z-index, so the bar needs one
          too (z-10) or the fade paints over it: pointer events still pass
          through and every box test passes, but nothing shows. */}
      <div
        data-nav-fade
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-0"
        style={{ height: "calc(130px + env(safe-area-inset-bottom))", background: "linear-gradient(to top, var(--bg-base) 58%, transparent)" }}
      />
      <motion.ul
        data-nav-pills
        onPan={onPan}
        onPanEnd={onPanEnd}
        className="relative z-10 grid h-[72px] w-full min-w-0 items-center px-1.5"
        // pan-y: the swipe is ours, the page's own vertical scroll is not.
        style={{
          gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))`,
          touchAction: "pan-y",
          background: "var(--nav-bg)",
          border: "1px solid var(--border)",
          borderRadius: 36,
          boxShadow: "var(--shadow)",
        }}
      >
        {TABS.map(({ href, label, ariaLabel, Icon, img, match, hero }, k) => {
          const active = match(pathname);
          return (
            <motion.li
              key={href}
              className="relative min-w-0"
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, ease: EASE, delay: reduce ? 0 : 0.04 + k * 0.035 }}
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
                    layoutId="nav-active"
                    className="absolute inset-0 rounded-[29px]"
                    style={{ background: "var(--nav-ind)", x: reduce ? 0 : nudge }}
                    transition={reduce ? { duration: 0 } : SHEET_SPRING}
                    aria-hidden="true"
                  />
                ) : null}
                {hero ? (
                  // Scan: a 36 px chip, the one raised thing in the bar; on
                  // /scan a 3 px ring marks it active.
                  //
                  // The fill is --accent-soft, not solid --accent, because the
                  // drawn icon is blue-violet glass: on a solid accent circle
                  // the brackets disappear into the blue and only the amber
                  // bar survives. Soft accent gives the glass something to
                  // read against and keeps Scan in the accent family in both
                  // schemes. The active ring goes solid for the same reason: a
                  // soft ring on a soft chip is no ring at all.
                  <span
                    className="nav-icon relative grid h-9 w-9 place-items-center rounded-full"
                    style={{ background: "var(--accent-soft)", boxShadow: active ? "0 0 0 3px var(--accent)" : undefined }}
                    aria-hidden="true"
                  >
                    {img ? <Image src={img} alt="" width={NAV_ICON} height={NAV_ICON} className="h-6 w-6" /> : <Icon size={20} weight="fill" />}
                  </span>
                ) : (
                  // The same 36 px slot the Scan chip occupies, so all five
                  // labels sit on one line. Without it the taller hero pushed
                  // only its own label down and Scan read as misaligned.
                  <span className="relative grid h-9 place-items-center" aria-hidden="true">
                    {img ? (
                      <Image src={img} alt="" width={NAV_ICON} height={NAV_ICON} className="nav-icon h-[26px] w-[26px]" />
                    ) : (
                      <Icon size={24} weight={active ? "fill" : "regular"} className="nav-icon" />
                    )}
                  </span>
                )}
                <span className="relative max-w-full truncate px-0.5">{label}</span>
              </Link>
            </motion.li>
          );
        })}
      </motion.ul>
    </nav>
  );
}
