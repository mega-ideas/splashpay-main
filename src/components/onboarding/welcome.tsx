"use client";

import { Coffee, PiggyBank, ShieldCheck, Wallet } from "@phosphor-icons/react";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { SplashzMark } from "./splashz-mark";

const POINTS: Array<{ tone: OrbTone; icon: React.ReactNode; title: string; body: string }> = [
  {
    tone: "gold",
    icon: <Coffee size={20} weight="fill" />,
    title: "Scan the table, order, pay",
    body: "Pay cafés on Splashz Menus in USDC or MYRC. The café sees your order in seconds.",
  },
  {
    tone: "blue",
    icon: <Wallet size={20} weight="fill" />,
    title: "Digital dollars and ringgit",
    body: "Hold USDC and MYRC, and send them to friends by @handle.",
  },
  {
    tone: "green",
    icon: <PiggyBank size={20} weight="fill" />,
    title: "See what you earn each day",
    body: "Move money to Earn and watch it grow at a variable rate, with the source shown.",
  },
];

/**
 * The first screen for someone who isn't signed in: what Splashz is, then
 * "Get started" (one sign-in sheet for new and returning people) or "Look
 * around first" (the app, signed out). Sending stablecoins never needs an ID
 * check; bank QRs, the card and bank cash-out will.
 */
export function Welcome({ configured, onStart, onBrowse }: { configured: boolean; onStart: () => void; onBrowse: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto"
      style={{ background: "var(--page-glow) no-repeat top / 100% 420px, var(--bg-base)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
    >
      <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-[calc(36px+env(safe-area-inset-top))]">
        <div className="flex items-center gap-2.5">
          <SplashzMark size={40} />
          <span className="text-[20px] font-bold tracking-tight">Splashz</span>
        </div>

        <h1 id="welcome-title" className="mt-8 text-[34px] font-bold leading-[1.08] tracking-tight">
          Your money, in your own wallet.
        </h1>
        <p className="mt-3 text-[16px] text-sub">Pay, send and grow with stablecoins on Solana. Splashz never holds your money.</p>

        <ul className="mt-7 flex flex-col gap-2.5">
          {POINTS.map((p) => (
            <li key={p.title} className="flex items-start gap-3 rounded-[20px] p-3.5" style={{ background: "var(--surface)", boxShadow: "var(--shadow)" }}>
              <Orb tone={p.tone} size="row">
                {p.icon}
              </Orb>
              <span className="min-w-0">
                <span className="block text-[16px] font-semibold leading-tight">{p.title}</span>
                <span className="mt-0.5 block text-[13.5px] text-sub">{p.body}</span>
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-auto flex flex-col gap-2.5 pt-8">
          {configured ? (
            <PillButton size="lg" onClick={onStart}>
              Get started
            </PillButton>
          ) : (
            <p className="rounded-2xl px-3 py-2 text-center text-[13px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
              Sign-in is unavailable right now.
            </p>
          )}
          <PillButton variant="secondary" size="lg" onClick={onBrowse}>
            Look around first
          </PillButton>
          <p className="mt-1 flex items-start justify-center gap-1.5 text-center text-[12.5px] text-sub">
            <ShieldCheck size={16} className="mt-px shrink-0" aria-hidden="true" />
            Sign up or sign in with Google, email or a passkey. No ID needed to start.
          </p>
        </div>
      </div>
    </div>
  );
}
