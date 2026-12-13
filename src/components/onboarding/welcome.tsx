"use client";

import { motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useTheme } from "next-themes";
import { EnvelopeSimple, Fingerprint, Moon, ShieldCheck, Sun, UserCircle } from "@/components/icons";
import { useHydrated } from "@/lib/client/storage";
import { PillButton } from "@/components/glass/pill-button";
import { publicConfig } from "@/lib/config";

const EASE = [0.2, 0, 0, 1] as const;

/**
 * The pitch panel: brand blue, the headline, and the swirl bled off the
 * corner. One composition at every width (14 Dec) - it is the aside on a
 * wide screen and the top of the page on a phone, so the two stopped being
 * different designs. Before this the phone had a night-teal stage with
 * orbiting coins that existed nowhere else.
 */
function Pitch({ phone = false }: { phone?: boolean }) {
  return (
    <>
      <div className="flex items-center gap-3">
        <Image src="/brand/splashz-swirl.webp" alt="" width={phone ? 30 : 34} height={phone ? 30 : 34} priority draggable={false} />
        <span className={phone ? "text-[21px] font-bold tracking-[-0.03em]" : "text-[25px] font-bold tracking-[-0.03em]"}>Splashz</span>
      </div>

      <div className={phone ? "relative z-10 mt-7" : "relative z-10 max-w-[600px]"}>
        <p className="flex items-center gap-2.5 text-[11.5px] font-bold uppercase tracking-[0.16em] lg:text-[12.5px]">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: "var(--welcome-pop)" }} aria-hidden="true" />
          A wallet for real life
        </p>
        <p
          className={
            phone
              ? "mt-3 text-[40px] font-bold leading-[0.98] tracking-[-0.045em]"
              : "mt-5 text-[clamp(44px,4.4vw,68px)] font-bold leading-[0.98] tracking-[-0.045em]"
          }
        >
          Your money.
          <br />
          Your <span style={{ color: "var(--welcome-pop)" }}>moves.</span>
        </p>
        <p className={phone ? "mt-4 max-w-[27ch] text-[15px] leading-relaxed opacity-90" : "mt-6 max-w-[27ch] text-[17px] leading-relaxed opacity-90"}>
          Pay, send and grow your money. All in the wallet you own.
        </p>
      </div>

      {/* The mark again, oversized and bled off the corner as a watermark.
          aria-hidden: the wordmark above already names the brand. */}
      <div
        className={phone ? "pointer-events-none absolute -bottom-20 -right-16 opacity-25" : "pointer-events-none absolute -bottom-24 -right-24 opacity-20"}
        aria-hidden="true"
      >
        <Image src="/brand/splashz-swirl.webp" alt="" width={phone ? 240 : 460} height={phone ? 240 : 460} />
      </div>
    </>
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
 * returning people alike), or exploring without one. Sending stablecoins never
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
          <Pitch />

          <p className="relative z-10 text-[13px] font-semibold opacity-80">Built for everyday money · Southeast Asia</p>
        </aside>

        <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col pb-[calc(20px+env(safe-area-inset-bottom))] lg:justify-center lg:px-10">
          {/* The phone gets the same panel, with the sign-in sheet pulled up
              over its bottom corners. -mt-7 plus the sheet's own radius is
              the overlap in the preview. */}
          <div
            className="relative overflow-hidden px-5 pb-16 pt-[calc(18px+env(safe-area-inset-top))] lg:hidden"
            style={{ background: "var(--welcome-panel)", color: "var(--welcome-panel-text)" }}
          >
            <Pitch phone />
          </div>

        <div
          className="relative z-10 -mt-7 flex flex-1 flex-col rounded-t-[28px] px-5 pt-6 lg:z-auto lg:mt-0 lg:flex-none lg:rounded-none lg:pt-0"
          style={{ background: "var(--bg-base)" }}
        >
          {/* The panel above carries the pitch at every width now, so this
              column introduces itself rather than repeating it. Step 1 of 2
              is honest for all three methods: you pick one here, then Google,
              the emailed code or the passkey prompt finishes it. */}
          <motion.p {...rise(0)} className="flex items-baseline justify-between text-[11.5px] font-bold uppercase tracking-[0.16em] text-sub">
            <span>Get started</span>
            <span className="tabular tracking-[0.1em]" aria-label="Step 1 of 2">
              01 / 02
            </span>
          </motion.p>
          <motion.h1 {...rise(1)} id="welcome-title" className="mt-3 text-[32px] font-bold leading-[1.05] tracking-[-0.035em]">
            Welcome to Splashz.
          </motion.h1>
          <motion.p {...rise(2)} className="mt-2 text-[15.5px] text-sub">
            Create an account or sign in to continue.
          </motion.p>

          <motion.div {...rise(3)} className="mt-6 flex flex-col gap-2.5 lg:mt-7">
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
            <button
              type="button"
              onClick={onBrowse}
              className="press min-h-12 rounded-full text-[15.5px] font-semibold"
              style={{ color: "var(--accent)" }}
            >
              Explore without an account <span aria-hidden="true">&#8599;</span>
            </button>

            <span className="mt-3 h-px w-full" style={{ background: "var(--line)" }} aria-hidden="true" />

            {/* The claim that matters most on this screen, so it gets a line
                of its own rather than a footnote. "Never holds your money" is
                the wording the project uses everywhere; the second sentence
                is why sign-in asks for no ID and where that stops. */}
            <p className="mt-3 flex items-start gap-2.5 text-[12.5px] leading-relaxed text-sub">
              <ShieldCheck size={17} className="mt-px shrink-0" style={{ color: "var(--accent)" }} aria-hidden="true" />
              <span>
                <span className="block font-semibold text-ink">Your wallet. Your control.</span>
                Splashz never holds your money. New or returning, it&apos;s the same sign-in, and no ID is needed to start.
              </span>
            </p>
          </motion.div>
        </div>
        </div>
      </div>
    </div>
  );
}
