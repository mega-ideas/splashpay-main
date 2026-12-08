"use client";

import { CheckCircle, Coffee, EnvelopeSimple, Fingerprint, PiggyBank, Plant, ShieldCheck, UserCircle, Wallet } from "@phosphor-icons/react";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { publicConfig } from "@/lib/config";
import { SplashzMark } from "./splashz-mark";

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

/**
 * The picture at the top of Welcome: what the app looks like in use, drawn
 * as three floating cards. Example figures, labelled as such; decorative.
 */
function Hero() {
  return (
    <div className="relative mx-auto mt-6 h-[268px] w-full max-w-[360px]" aria-hidden="true">
      {/* Glow behind the cards */}
      <div className="absolute inset-x-6 top-8 h-52 rounded-full blur-3xl" style={{ background: "var(--accent-soft)" }} />

      {/* Balance card */}
      <div
        className="float-a absolute left-2 top-3 w-[78%] rounded-[26px] p-5"
        style={{
          background: "var(--surface)",
          boxShadow: "var(--shadow)",
          border: "1px solid var(--line)",
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-sub">Total balance</span>
          <span
            className="rounded-full px-2 py-0.5 text-[10.5px] font-bold"
            style={{
              background: "var(--chip-neutral-bg)",
              color: "var(--text-sub)",
            }}
          >
            Example
          </span>
        </div>
        <p className="amount mt-1.5 text-[34px] leading-none">
          RM 1,280<span className="text-[20px] text-sub">.50</span>
        </p>
        <div className="mt-3 flex gap-1.5">
          <span
            className="rounded-full px-2.5 py-1 text-[11.5px] font-bold"
            style={{
              background: "var(--chip-blue-bg)",
              color: "var(--blue-text)",
            }}
          >
            USDC
          </span>
          <span
            className="rounded-full px-2.5 py-1 text-[11.5px] font-bold"
            style={{
              background: "var(--chip-gold-bg)",
              color: "var(--gold-text)",
            }}
          >
            MYRC
          </span>
        </div>
      </div>

      {/* Paid at a café */}
      <div
        className="float-b absolute bottom-[54px] right-0 flex w-[76%] items-center gap-2.5 rounded-[20px] p-3"
        style={{
          background: "var(--surface)",
          boxShadow: "var(--shadow)",
          border: "1px solid var(--line)",
        }}
      >
        <Orb tone="gold" size="sm">
          <Coffee size={18} weight="fill" />
        </Orb>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-semibold">Kopi Corner</span>
          <span className="block text-[12px] text-sub">Paid in USDC</span>
        </span>
        <span className="flex items-center gap-1 text-[13px] font-bold text-green">
          <CheckCircle size={16} weight="fill" />
          RM 12.80
        </span>
      </div>

      {/* Earn */}
      <div
        className="float-a absolute bottom-0 left-4 flex items-center gap-2 rounded-full py-2 pl-2 pr-3.5"
        style={{
          background: "var(--surface)",
          boxShadow: "var(--shadow)",
          border: "1px solid var(--line)",
          animationDelay: "-2s",
        }}
      >
        <Orb tone="teal" size="sm">
          <Plant size={16} weight="fill" />
        </Orb>
        <span className="text-[12.5px] font-semibold">Earn · variable rate</span>
      </div>
    </div>
  );
}

/**
 * The first screen for someone who isn't signed in: a picture of the app,
 * what Splashz is, then sign in with Google, email or a passkey (new and
 * returning people alike), or "Look around first". Sending stablecoins never
 * needs an ID check; bank QRs, the card and bank cash-out will.
 */
export function Welcome({ configured, onStart, onBrowse }: { configured: boolean; onStart: (method?: unknown) => void; onBrowse: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto"
      style={{
        background: "var(--page-glow) no-repeat top / 100% 520px, var(--bg-base)",
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
    >
      <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-[calc(24px+env(safe-area-inset-top))]">
        <div className="flex items-center gap-2.5">
          <SplashzMark size={36} />
          <span className="text-[19px] font-bold tracking-tight">Splashz</span>
        </div>

        <Hero />

        <h1 id="welcome-title" className="mt-7 text-[34px] font-bold leading-[1.05] tracking-[-0.03em]">
          Your money, in your own wallet.
        </h1>
        <p className="mt-2.5 text-[16px] text-sub">Pay, send and grow with stablecoins on Solana. Splashz never holds your money.</p>

        <ul className="no-scrollbar -mx-5 mt-5 flex snap-x gap-2.5 overflow-x-auto px-5">
          {POINTS.map((p) => (
            <li
              key={p.title}
              className="flex w-[78%] shrink-0 snap-start items-start gap-2.5 rounded-[20px] p-3.5"
              style={{
                background: "var(--surface)",
                boxShadow: "var(--shadow)",
              }}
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
        </ul>

        <div className="mt-auto flex flex-col gap-2.5 pt-7">
          {configured ? (
            <>
              <PillButton size="lg" onClick={() => onStart("google")}>
                <UserCircle size={20} weight="bold" aria-hidden="true" />
                Continue with Google
              </PillButton>
              {publicConfig.privyApple ? (
                <PillButton variant="secondary" size="lg" onClick={() => onStart("apple")}>
                  <UserCircle size={20} weight="bold" aria-hidden="true" />
                  Continue with Apple
                </PillButton>
              ) : null}
              <div className="grid grid-cols-2 gap-2.5">
                <PillButton variant="secondary" size="lg" onClick={() => onStart("email")}>
                  <EnvelopeSimple size={20} weight="bold" aria-hidden="true" />
                  Email
                </PillButton>
                <PillButton variant="secondary" size="lg" onClick={() => onStart("passkey")}>
                  <Fingerprint size={20} weight="bold" aria-hidden="true" />
                  Passkey
                </PillButton>
              </div>
            </>
          ) : (
            <p
              className="rounded-2xl px-3 py-2 text-center text-[13px]"
              style={{
                background: "var(--chip-gold-bg)",
                color: "var(--gold-text)",
              }}
            >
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
        </div>
      </div>
    </div>
  );
}
