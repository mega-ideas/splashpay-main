"use client";

import Link from "next/link";
import { useState } from "react";
import { CaretRight, EnvelopeSimple, Fingerprint, Key, UserCircle, PaintBrush, ShieldCheck, Warning } from "@phosphor-icons/react";
import { SubPage } from "@/components/shell/sub-page";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { cn } from "@/lib/cn";

const METHOD = {
  email: { label: "Email", Icon: EnvelopeSimple },
  google_oauth: { label: "Google", Icon: UserCircle },
  apple_oauth: { label: "Apple", Icon: UserCircle },
  passkey: { label: "Passkey (Face ID)", Icon: Fingerprint },
} as const;

const WARNINGS = [
  "Anyone with this key can take everything in your wallet.",
  "Splash will never ask for your private key. Nobody from Splash will.",
  "Don't screenshot it or paste it into chats, emails or websites.",
];

export default function SecurityPage() {
  const wallet = useSplashWallet();
  const [exportOpen, setExportOpen] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function doExport() {
    setError(null);
    try {
      // Privy's own modal shows the key; Splash never sees it.
      await wallet.exportKey();
      setExportOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export didn't open.");
    }
  }

  return (
    <SubPage title="Security">
      <GlassCard strong className="flex items-center gap-3 p-4">
        <Orb tone="teal" size="lg">
          <ShieldCheck size={26} weight="fill" />
        </Orb>
        <p className="text-[15px]">
          <b>Splash never holds your money.</b> Your wallet is yours, and every payment needs your approval.
        </p>
      </GlassCard>

      <h2 data-rise className="px-1 text-[15px] font-semibold text-sub">
        Sign-in methods
      </h2>
      <GlassCard className="px-4 py-1">
        {!wallet.authenticated ? (
          <p className="py-4 text-[14px] text-sub">Sign in to see your sign-in methods.</p>
        ) : (
          <ul>
            {wallet.signInMethods.map((m, i) => {
              const meta = METHOD[m as keyof typeof METHOD];
              if (!meta) return null;
              return (
                <li key={`${m}-${i}`} className={cn("flex min-h-14 items-center gap-3 py-2", i > 0 && "border-t border-line")}>
                  <meta.Icon size={22} />
                  <span className="flex-1 text-[16px] font-semibold">{meta.label}</span>
                  <span className="text-[13px] text-green">On</span>
                </li>
              );
            })}
          </ul>
        )}
      </GlassCard>
      {wallet.authenticated && wallet.signInMethods.length < 2 ? (
        <p data-rise className="rounded-2xl px-4 py-3 text-[14px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
          Add a backup sign-in so you can always get back in. You can add one from the sign-in screen with another method.
        </p>
      ) : null}

      <h2 data-rise className="px-1 text-[15px] font-semibold text-sub">
        Your key
      </h2>
      <GlassCard className="px-4 py-1">
        <button
          type="button"
          onClick={() => {
            setUnderstood(false);
            setExportOpen(true);
          }}
          disabled={!wallet.authenticated}
          className="press flex min-h-16 w-full items-center gap-3 py-2 text-left disabled:opacity-45"
        >
          <Orb tone="red" size="md">
            <Key size={20} weight="fill" />
          </Orb>
          <span className="flex-1">
            <span className="block text-[16px] font-semibold">Export private key</span>
            <span className="block text-[13px] text-sub">For moving your wallet to another app</span>
          </span>
          <CaretRight size={18} className="text-sub" />
        </button>
        <Link href="/me/appearance" className="press flex min-h-16 items-center gap-3 border-t border-line py-2">
          <Orb tone="gold" size="md">
            <PaintBrush size={20} weight="fill" />
          </Orb>
          <span className="flex-1 text-[16px] font-semibold">Appearance</span>
          <CaretRight size={18} className="text-sub" />
        </Link>
      </GlassCard>

      {wallet.authenticated ? (
        <PillButton data-rise variant="secondary" onClick={() => void wallet.logout()}>
          Sign out
        </PillButton>
      ) : null}

      <Sheet open={exportOpen} onClose={() => setExportOpen(false)} title="Export private key">
        <div className="flex items-center gap-3">
          <Orb tone="red" size="lg">
            <Warning size={26} weight="fill" />
          </Orb>
          <p className="text-[20px] font-bold">Before you export</p>
        </div>
        <ul className="mt-4 flex flex-col gap-2">
          {WARNINGS.map((w) => (
            <li key={w} className="rounded-2xl px-3.5 py-3 text-[14px]" style={{ background: "var(--chip-neutral-bg)" }}>
              {w}
            </li>
          ))}
        </ul>
        <label className="mt-4 flex min-h-11 items-center gap-3 px-1 text-[14px] font-semibold">
          <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="h-5 w-5 accent-[var(--red-text)]" />
          I understand. I&apos;ll keep it secret.
        </label>
        {error ? <p className="mt-1 text-[13px] text-red">{error}</p> : null}
        <PillButton size="lg" className="mt-3" disabled={!understood} onClick={doExport}>
          Continue to export
        </PillButton>
        <PillButton variant="ghost" className="mt-1 w-full" onClick={() => setExportOpen(false)}>
          Cancel
        </PillButton>
      </Sheet>
    </SubPage>
  );
}
