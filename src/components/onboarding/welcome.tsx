"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import Image from "next/image";
import { useTheme } from "next-themes";
import { Coffee, EnvelopeSimple, Fingerprint, Moon, PaperPlaneTilt, PiggyBank, Plant, ShieldCheck, Sun, UserCircle, Wallet } from "@/components/icons";
import { useHydrated } from "@/lib/client/storage";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { publicConfig } from "@/lib/config";

const POINTS: Array<{
  tone: OrbTone;
  icon: React.ReactNode;
  title: string;
  body: string;
}> = [
  {
    tone: "gold",
    icon: <Coffee size={18} weight="fill" />,
    title: "Scan the table, order, pay",
    body: "Pay cafés in USDC or MYRC. They see your order in seconds.",
  },
  {
    tone: "blue",
    icon: <Wallet size={18} weight="fill" />,
    title: "Digital dollars and ringgit",
    body: "Hold USDC and MYRC, and send them to friends by @handle.",
  },
  {
    tone: "green",
    icon: <PiggyBank size={18} weight="fill" />,
    title: "See what you earn each day",
    body: "Move money to Earn at a variable rate, with the source shown.",
  },
];

/** Example activity the stage cycles through: pay, send, earn. */
const FEED = [
  { Icon: Coffee, title: "Kopi Corner", sub: "Paid in USDC", amount: "−RM 12.80", up: false },
  { Icon: PaperPlaneTilt, title: "To @aisyah", sub: "Splashz to Splashz · no fee", amount: "−RM 25.00", up: false },
  { Icon: Plant, title: "Earn", sub: "Variable rate · today", amount: "+RM 0.04", up: true },
] as const;

/** Tokens on the orbits: letters, not logos. */
const ORBITS = [
  { d: 196, dur: 38, label: "USDC", start: 20 },
  { d: 268, dur: 52, label: "MYRC", start: 200 },
  { d: 330, dur: 70, label: "SOL", start: 115 },
];

const EASE = [0.2, 0, 0, 1] as const;

/**
 * The brand stage at the top of Welcome: the Splashz mark lit on night teal,
 * three slow orbits carrying the coins you hold, and an Example feed that
 * shows what the app does (pay, send, earn). The mark follows the pointer a
 * few pixels. Reduced motion: everything holds still on the first item.
 */
function Stage() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  // Pointer parallax, springy and tiny.
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 120, damping: 18, mass: 0.6 });
  const sy = useSpring(py, { stiffness: 120, damping: 18, mass: 0.6 });
  const markX = useTransform(sx, (v) => v * 10);
  const markY = useTransform(sy, (v) => v * 10);
  const ringX = useTransform(sx, (v) => v * -5);
  const ringY = useTransform(sy, (v) => v * -5);

  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setI((n) => (n + 1) % FEED.length), 2800);
    return () => clearInterval(t);
  }, [reduce]);

  function onMove(e: React.PointerEvent) {
    if (reduce || e.pointerType !== "mouse" || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  }
  function onLeave() {
    px.set(0);
    py.set(0);
  }

  const item = FEED[i] ?? FEED[0];

  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className="stage relative h-[392px] overflow-hidden rounded-b-[36px]"
      aria-hidden="true"
    >
      {/* Fine grid that fades out from the centre */}
      <div className="stage-grid absolute inset-0" />

      {/* Brand row */}
      {/* pr-[68px]: the appearance toggle is fixed over this row - 44px wide,
          16px off the right edge - so the row has to end before it. Without
          that the toggle sat on top of the pill and clipped it to "On S". */}
      <div className="absolute inset-x-0 top-0 flex items-center gap-2 pl-5 pr-[68px] pt-[calc(18px+env(safe-area-inset-top))]">
        <Image src="/brand/splashz-swirl.webp" alt="" width={28} height={28} priority draggable={false} />
        <span className="text-[17px] font-bold tracking-[-0.02em]" style={{ color: "var(--stage-ink)" }}>
          Splashz
        </span>
        <span className="stage-pill ml-auto shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold">On Solana</span>
      </div>

      {/* Orbits, fading out toward the feed like a horizon */}
      <div className="stage-orbits absolute inset-0">
      <motion.div className="absolute left-1/2 top-[172px]" style={{ x: ringX, y: ringY }}>
        {ORBITS.map((o, k) => (
          <motion.div
            key={o.label}
            className="absolute rounded-full"
            style={{
              width: o.d,
              height: o.d,
              left: -o.d / 2,
              top: -o.d / 2,
              border: `1px ${k === 1 ? "dashed" : "solid"} var(--stage-line)`,
            }}
            initial={reduce ? false : { opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.9, ease: EASE, delay: 0.15 + k * 0.09 }}
          >
            <div className="orbit absolute inset-0" style={{ animationDuration: `${o.dur}s`, rotate: `${o.start}deg` }}>
              <div className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2">
                <div className="orbit-counter" style={{ animationDuration: `${o.dur}s`, rotate: `${-o.start}deg` }}>
                  <span className="stage-coin">
                    <span className="stage-coin-dot">{o.label[0]}</span>
                    {o.label}
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </motion.div>
      </div>

      {/* The mark, lit */}
      <motion.div className="absolute left-1/2 top-[172px]" style={{ x: markX, y: markY }}>
        <div className="stage-bloom absolute -left-[110px] -top-[110px] h-[220px] w-[220px] rounded-full" />
        <motion.div
          className="absolute -left-[52px] -top-[52px]"
          initial={reduce ? false : { opacity: 0, scale: 0.6, filter: "blur(12px)" }}
          animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
          transition={{ duration: 1, ease: EASE }}
        >
          {/* The swirl, not the inline Z. The 13 Dec mark change moved the
              desktop panel to the swirl and left this one behind, so the same
              screen showed two different marks depending on the width - and
              the loading screen that hands over to it showed a third. */}
          <div className="stage-mark-float">
            <Image src="/brand/splashz-swirl.webp" alt="" width={104} height={104} priority draggable={false} />
          </div>
        </motion.div>
      </motion.div>

      {/* Example feed */}
      <div className="absolute inset-x-5 bottom-5 z-10">
        <p className="mb-2 flex items-center justify-between px-1 text-[10.5px] font-semibold uppercase tracking-[0.14em]" style={{ color: "var(--stage-sub)" }}>
          <span>Example activity</span>
          <span className="flex gap-1.5">
            {FEED.map((_, k) => (
              <span key={k} className="stage-dot h-1 rounded-full" data-on={k === i ? "" : undefined} />
            ))}
          </span>
        </p>
        <div className="stage-card flex h-[64px] items-center gap-3 rounded-[20px] px-3">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={i}
              className="flex min-w-0 flex-1 items-center gap-3"
              initial={{ opacity: 0, y: 14, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -14, filter: "blur(4px)" }}
              transition={{ duration: 0.45, ease: EASE }}
            >
              <span className="stage-icon grid h-10 w-10 shrink-0 place-items-center rounded-[13px]">
                <item.Icon size={20} weight="fill" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold" style={{ color: "var(--stage-ink)" }}>
                  {item.title}
                </span>
                <span className="block truncate text-[12px]" style={{ color: "var(--stage-sub)" }}>
                  {item.sub}
                </span>
              </span>
              <span className="tabular text-[14px] font-bold" style={{ color: item.up ? "var(--stage-mint)" : "var(--stage-ink)" }}>
                {item.amount}
              </span>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

/**
 * Light or dark, from the sign-in screen itself: someone who has not signed
 * in yet cannot reach Profile to change it, and the first screen is exactly
 * where a dark-room user wants the switch.
 *
 * It flips between light and dark only. "System" stays available in Profile -
 * offering three states behind one button would make the next tap a guess.
 * Before hydration it renders the frame with no icon, because which icon is
 * right is not known on the server and a wrong one would flicker.
 */
function AppearanceToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useHydrated();
  const dark = resolvedTheme === "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={mounted ? (dark ? "Switch to light" : "Switch to dark") : "Switch appearance"}
      className="press fixed right-4 top-[calc(14px+env(safe-area-inset-top))] z-10 grid h-11 w-11 place-items-center rounded-full lg:right-6 lg:top-6"
      style={{ background: "var(--surface)", border: "1px solid var(--line)", boxShadow: "var(--shadow)" }}
    >
      {mounted ? dark ? <Sun size={20} weight="fill" /> : <Moon size={20} weight="fill" /> : null}
    </button>
  );
}

/**
 * The first screen for someone who isn't signed in: the brand stage, what
 * Splashz is, then sign in with Google, email or a passkey (new and
 * returning people alike), or "Look around first". Sending stablecoins never
 * needs an ID check; bank QRs, the card and bank cash-out will.
 */
export function Welcome({ configured, onStart, onBrowse }: { configured: boolean; onStart: (method?: unknown) => void; onBrowse: () => void }) {
  const reduce = useReducedMotion();
  const rise = (k: number) =>
    reduce ? {} : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, ease: EASE, delay: 0.25 + k * 0.06 } };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto"
      style={{ background: "var(--bg-base)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
    >
      {/* From 1024px the screen splits: the pitch moves into a brand panel on
          the left and the right column carries only the sign-in. Below that
          it is one column and the panel is not rendered at all, so a phone
          never pays for it. */}
      <AppearanceToggle />
      <div className="min-h-dvh lg:grid lg:grid-cols-[1.18fr_1fr]">
        <aside
          className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-12"
          style={{ background: "var(--welcome-panel)", color: "var(--welcome-panel-text)" }}
        >
          <div className="flex items-center gap-3">
            {/* The real Splashz mark, white on the panel. The inline Z is a
                different mark and does not belong on sign-in. */}
            <Image src="/brand/splashz-swirl.webp" alt="" width={34} height={34} priority />
            <span className="text-[25px] font-bold tracking-[-0.03em]">Splashz</span>
          </div>

          <div className="relative z-10 max-w-[600px]">
            <p className="flex items-center gap-2.5 text-[12.5px] font-bold uppercase tracking-[0.16em]">
              <span className="h-2 w-2 rounded-full" style={{ background: "var(--welcome-pop)" }} aria-hidden="true" />
              A wallet for real life
            </p>
            <p className="mt-5 text-[clamp(44px,4.4vw,68px)] font-bold leading-[0.98] tracking-[-0.045em]">
              Your money.
              <br />
              Your <span style={{ color: "var(--welcome-pop)" }}>moves.</span>
            </p>
            <p className="mt-6 max-w-[27ch] text-[17px] leading-relaxed opacity-90">
              Pay, send and grow your money. All in the wallet you own.
            </p>
          </div>

          {/* The mark again, oversized and bled off the corner as a watermark.
              aria-hidden: the wordmark above already names the brand. */}
          <div className="pointer-events-none absolute -bottom-24 -right-24 opacity-20" aria-hidden="true">
            <Image src="/brand/splashz-swirl.webp" alt="" width={460} height={460} />
          </div>

          <p className="relative z-10 text-[13px] font-semibold opacity-80">Built for everyday money · Southeast Asia</p>
        </aside>

        <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col pb-[calc(20px+env(safe-area-inset-bottom))] lg:justify-center lg:px-10">
          <div className="lg:hidden">
            <Stage />
          </div>

        <div className="flex flex-1 flex-col px-5 lg:flex-none">
          {/* The brand panel carries the pitch on a wide screen, so the right
              column introduces itself instead of repeating it. */}
          <motion.h1 {...rise(0)} id="welcome-title" className="mt-6 text-[32px] font-bold leading-[1.05] tracking-[-0.035em] lg:mt-0">
            <span className="lg:hidden">Your money, in your own wallet.</span>
            <span className="hidden lg:inline">Welcome to Splashz.</span>
          </motion.h1>
          <motion.p {...rise(1)} className="mt-2 text-[15.5px] text-sub">
            <span className="lg:hidden">Pay, send and grow with stablecoins on Solana. Splashz never holds your money.</span>
            <span className="hidden lg:inline">Create an account or sign in to continue. Splashz never holds your money.</span>
          </motion.p>

          <motion.ul {...rise(2)} className="no-scrollbar -mx-5 mt-4 flex snap-x gap-2.5 overflow-x-auto px-5 pb-1 lg:hidden">
            {POINTS.map((p) => (
              <li
                key={p.title}
                className="flex w-[78%] shrink-0 snap-start items-start gap-2.5 rounded-[20px] p-3.5"
                style={{ background: "var(--surface)", boxShadow: "var(--shadow)", border: "1px solid var(--line)" }}
              >
                <Orb tone={p.tone} size="sm">
                  {p.icon}
                </Orb>
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold leading-tight">{p.title}</span>
                  <span className="mt-0.5 block text-[13px] text-sub">{p.body}</span>
                </span>
              </li>
            ))}
          </motion.ul>

          <motion.div {...rise(3)} className="mt-auto flex flex-col gap-2.5 pt-6 lg:mt-7 lg:pt-0">
            {configured ? (
              <>
                <PillButton size="lg" onClick={() => onStart("google")}>
                  <UserCircle size={20} weight="fill" aria-hidden="true" />
                  Continue with Google
                </PillButton>
                {publicConfig.privyApple ? (
                  <PillButton variant="secondary" size="lg" onClick={() => onStart("apple")}>
                    <UserCircle size={20} aria-hidden="true" />
                    Continue with Apple
                  </PillButton>
                ) : null}
                <p className="my-1 flex items-center gap-3 text-[12.5px] text-sub">
                  <span className="h-px flex-1" style={{ background: "var(--line)" }} aria-hidden="true" />
                  or continue with
                  <span className="h-px flex-1" style={{ background: "var(--line)" }} aria-hidden="true" />
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <PillButton variant="secondary" size="lg" onClick={() => onStart("email")}>
                    <EnvelopeSimple size={20} aria-hidden="true" />
                    Email
                  </PillButton>
                  <PillButton variant="secondary" size="lg" onClick={() => onStart("passkey")}>
                    <Fingerprint size={20} aria-hidden="true" />
                    Passkey
                  </PillButton>
                </div>
              </>
            ) : (
              <p className="rounded-2xl px-3 py-2 text-center text-[13px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
                Sign-in is unavailable right now.
              </p>
            )}
            <button type="button" onClick={onBrowse} className="press min-h-12 rounded-full text-[16px] font-semibold text-ink">
              Look around first
            </button>
            <p className="flex items-start justify-center gap-1.5 text-center text-[12.5px] text-sub">
              <ShieldCheck size={16} className="mt-px shrink-0" aria-hidden="true" />
              New or returning, it&apos;s the same sign-in. No ID needed to start.
            </p>
          </motion.div>
        </div>
        </div>
      </div>
    </div>
  );
}
