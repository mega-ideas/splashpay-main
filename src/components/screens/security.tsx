"use client";

import Link from "next/link";
import { useSyncExternalStore, useState } from "react";
import { CaretRight, CheckCircle, DeviceMobile, Devices, IdentificationCard, Key, PaintBrush, Plus, ShieldCheck } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { ExportKeySheet } from "@/components/security/export-key-sheet";
import { deviceLabel, type UaData } from "@/components/security/device-label";
import { METHOD } from "@/components/security/methods";
import { BackupOptions, useBackupLinker, usePrivyMethods } from "@/components/security/privy-link";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { publicConfig } from "@/lib/config";
import { cn } from "@/lib/cn";

function Chip({ children, tone = "gold" }: { children: React.ReactNode; tone?: "gold" | "green" | "neutral" }) {
  const bg = tone === "green" ? "var(--chip-green-bg)" : tone === "neutral" ? "var(--chip-neutral-bg)" : "var(--chip-gold-bg)";
  const fg = tone === "green" ? "var(--green-text)" : tone === "neutral" ? "var(--text-sub)" : "var(--gold-text)";
  return (
    <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: bg, color: fg }}>
      {children}
    </span>
  );
}

function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="px-1 text-[15px] font-semibold text-sub">
      {children}
    </h2>
  );
}

/** Sign-in methods from Privy, with "Add a backup sign-in". Only inside PrivyProvider. */
function PrivySignIns() {
  const methods = usePrivyMethods();
  const [adding, setAdding] = useState(false);
  const { link, error } = useBackupLinker(() => setAdding(false));
  return (
    <>
      <GlassCard rise={false} className="px-4 py-1">
        <ul aria-label="Your sign-in methods">
          {methods.map((m, i) => {
            const { Icon } = METHOD[m.type];
            return (
              <li key={m.key} className={cn("flex min-h-16 items-center gap-3 py-2", i > 0 && "border-t border-line")}>
                <Orb tone="teal" size="md">
                  <Icon size={20} weight="fill" />
                </Orb>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold">{m.label}</span>
                  {m.detail ? <span className="block truncate text-[13px] text-sub">{m.detail}</span> : null}
                </span>
                <Chip tone="green">On</Chip>
              </li>
            );
          })}
          <li className={cn(methods.length > 0 && "border-t border-line")}>
            <button type="button" onClick={() => setAdding(true)} className="press flex min-h-16 w-full items-center gap-3 py-2 text-left">
              <Orb tone="ink" size="md">
                <Plus size={20} weight="bold" />
              </Orb>
              <span className="flex-1">
                <span className="block text-[16px] font-semibold">Add a backup sign-in</span>
                <span className="block text-[13px] text-sub">{publicConfig.privyApple ? "Apple, email or another passkey" : "Google, email or another passkey"}</span>
              </span>
              <CaretRight size={16} className="text-sub" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </GlassCard>
      {methods.length < 2 ? (
        <p className="rounded-2xl px-4 py-3 text-[14px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
          You have one way in. If you lose it, you lose your wallet. Add a second sign-in.
        </p>
      ) : null}
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a backup sign-in">
        <p className="text-[20px] font-bold">Add a backup sign-in</p>
        <p className="mt-1 text-[14px] text-sub">It opens our sign-in provider&apos;s window. Your wallet stays the same.</p>
        <div className="mt-3">
          <BackupOptions linked={methods.map((m) => m.type)} onPick={link} />
        </div>
        {error ? (
          <p role="alert" className="mt-2 text-[13px] font-semibold text-red">
            {error}
          </p>
        ) : null}
        <PillButton variant="ghost" className="mt-2 w-full" onClick={() => setAdding(false)}>
          Not now
        </PillButton>
      </Sheet>
    </>
  );
}

const noSubscribe = () => () => {};

/** "Chrome on Android" for this browser; "This browser" on the server. */
function useThisDevice(): string {
  return useSyncExternalStore(
    noSubscribe,
    () => deviceLabel(navigator.userAgent, (navigator as Navigator & { userAgentData?: UaData }).userAgentData ?? null),
    () => "This browser",
  );
}

/**
 * Only this device. Privy doesn't list sign-in sessions, so Splash doesn't
 * show (or invent) any others.
 */
function DevicesCard() {
  const label = useThisDevice();
  return (
    <GlassCard rise={false} className="px-4 py-1">
      <div className="flex min-h-16 items-center gap-3 py-2">
        <Orb tone="teal" size="md">
          <DeviceMobile size={20} weight="fill" />
        </Orb>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold">{label}</span>
          <span className="block text-[13px] text-sub">This device · Active now</span>
        </span>
      </div>
      <div className="flex min-h-16 items-center gap-3 border-t border-line py-2">
        <Orb tone="ink" size="md">
          <Devices size={20} weight="fill" />
        </Orb>
        <span className="flex-1">
          <span className="block text-[16px] font-semibold">On a desktop or another phone?</span>
          <span className="block text-[13px] text-sub">Sign in with the same Google, email or passkey.</span>
        </span>
      </div>
    </GlassCard>
  );
}

export function SecurityScreen() {
  const wallet = useSplashWallet();
  const [exporting, setExporting] = useState(false);
  const privy = Boolean(publicConfig.privyAppId);
  const signedIn = wallet.authenticated && Boolean(wallet.address);

  return (
    <>
      <GlassCard data-rise strong className="flex items-start gap-3 p-4">
        <Orb tone="teal" size="lg">
          <ShieldCheck size={26} weight="fill" />
        </Orb>
        <div>
          <p className="text-[16px] font-bold">Your wallet is yours · no seed phrase</p>
          <p className="mt-0.5 text-[14px] text-sub">
            Splashz never holds your money. Your sign-in is your recovery, so keep two.
          </p>
        </div>
      </GlassCard>

      <section data-rise className="flex flex-col gap-2" aria-labelledby="sec-signin">
        <SectionTitle id="sec-signin">Sign-in and recovery</SectionTitle>
        {privy && signedIn ? (
          <PrivySignIns />
        ) : (
          <GlassCard rise={false} className="flex flex-col items-start gap-3 p-4">
            {!privy ? (
              <p className="text-[14px] text-sub">
                Sign-in isn&apos;t set up on this deployment (NEXT_PUBLIC_PRIVY_APP_ID), so there are no sign-in methods to show.
              </p>
            ) : (
              <>
                <p className="text-[14px] text-sub">Sign in to see your sign-in methods.</p>
                <PillButton onClick={wallet.login}>Sign in</PillButton>
              </>
            )}
          </GlassCard>
        )}
      </section>

      {signedIn ? (
        <section data-rise className="flex flex-col gap-2" aria-labelledby="sec-devices">
          <SectionTitle id="sec-devices">Devices</SectionTitle>
          <DevicesCard />
        </section>
      ) : null}

      <section data-rise className="flex flex-col gap-2" aria-labelledby="sec-pay">
        <SectionTitle id="sec-pay">Payments</SectionTitle>
        <GlassCard rise={false} className="px-4 py-1">
          <div className="flex min-h-16 items-center gap-3 py-2">
            <Orb tone="teal" size="md">
              <CheckCircle size={20} weight="fill" />
            </Orb>
            <span className="flex-1">
              <span className="block text-[16px] font-semibold">You approve every payment</span>
              <span className="block text-[13px] text-sub">Nothing leaves your wallet until you tap Confirm payment.</span>
            </span>
            <Chip tone="green">Always on</Chip>
          </div>
          <div className="flex min-h-16 items-center gap-3 border-t border-line py-2">
            <Orb tone="ink" size="md">
              <ShieldCheck size={20} weight="fill" />
            </Orb>
            <span className="flex-1">
              <span className="block text-[16px] font-semibold">Face ID for every payment</span>
              <span className="block text-[13px] text-sub">A passkey check before each payment. Not switched on yet.</span>
            </span>
            <Chip>Coming soon</Chip>
          </div>
        </GlassCard>
      </section>

      <section data-rise className="flex flex-col gap-2" aria-labelledby="sec-keys">
        <SectionTitle id="sec-keys">Verification and keys</SectionTitle>
        <GlassCard rise={false} className="px-4 py-1">
          <Link href="/me/verify" className="press flex min-h-16 items-center gap-3 py-2">
            <Orb tone="violet" size="md">
              <IdentificationCard size={20} weight="fill" />
            </Orb>
            <span className="flex-1">
              <span className="block text-[16px] font-semibold">Verify once</span>
              <span className="block text-[13px] text-sub">For DuitNow shops and bank cash-out</span>
            </span>
            <Chip tone="neutral">Not yet</Chip>
            <CaretRight size={16} className="text-sub" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={() => setExporting(true)}
            disabled={!signedIn}
            className="press flex min-h-16 w-full items-center gap-3 border-t border-line py-2 text-left disabled:opacity-45"
          >
            <Orb tone="red" size="md">
              <Key size={20} weight="fill" />
            </Orb>
            <span className="flex-1">
              <span className="block text-[16px] font-semibold">Export private key</span>
              <span className="block text-[13px] text-sub">Advanced · move to Phantom or another wallet</span>
            </span>
            <CaretRight size={16} className="text-sub" aria-hidden="true" />
          </button>
        </GlassCard>
        <p className="px-1 text-[12px] text-sub">Splashz will never ask for your private key.</p>
      </section>

      <Link data-rise href="/me/appearance" className="glass press flex min-h-16 items-center gap-3 p-3">
        <Orb tone="gold" size="md">
          <PaintBrush size={20} weight="fill" />
        </Orb>
        <span className="flex-1 text-[16px] font-semibold">Appearance</span>
        <CaretRight size={16} className="text-sub" aria-hidden="true" />
      </Link>

      {signedIn && privy ? (
        <PillButton data-rise variant="secondary" onClick={() => void wallet.logout()}>
          Sign out
        </PillButton>
      ) : null}

      <ExportKeySheet open={exporting} onClose={() => setExporting(false)} />
    </>
  );
}
