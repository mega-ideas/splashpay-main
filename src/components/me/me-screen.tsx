"use client";

import { useState } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Briefcase, Camera, Check, ClockCounterClockwise, Copy, CreditCard, CurrencyCircleDollar, DotsNine, Globe, Info, Key, Palette, PencilSimple, ShareNetwork, ShieldCheck, SignOut, Sparkle, SquaresFour, Tag } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { PillButton } from "@/components/glass/pill-button";
import { ProfileAvatar } from "@/components/me/avatar";
import { ListTitle, Row, StatusChip, SwitchRow } from "@/components/me/me-list";
import { AboutSheet, PaymentSheet } from "@/components/me/me-sheets";
import { shortAddress } from "@/components/me/profile";
import { HandleSheet, NameSheet } from "@/components/me/profile-sheets";
import { WhatsNextRow } from "@/components/me/whats-next";
import { EditWidgetsSheet } from "@/components/home/widgets";
import { setFloatingZeke, useFloatingZeke } from "@/components/shell/floating-zeke";
import { TagChip } from "@/components/grow/bits";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { currentPalette } from "@/lib/client/palette";
import { useJson } from "@/lib/client/hooks";
import { publicConfig } from "@/lib/config";
import { useMoney } from "@/lib/client/currency";
import { useHydrated } from "@/lib/client/storage";
import { PALETTE_LABEL } from "@/lib/prefs";
import { ArtHero } from "@/components/blueprint/blueprint-art";

function CopyAddress({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={copied ? "Wallet address copied" : "Copy wallet address"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(address);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        } catch {
          setCopied(false);
        }
      }}
      className="press grid h-11 w-11 place-items-center rounded-full text-sub"
    >
      {copied ? <Check size={18} weight="bold" className="text-green" /> : <Copy size={18} />}
    </button>
  );
}

/** "Clean · System": the theme on <html> and the light/dark choice, once hydrated. */
function CurrencyValue() {
  const mounted = useHydrated();
  const money = useMoney();
  // Nothing until hydrated: the server cannot read this device's choice, and
  // a wrong currency flashing in a settings row is worse than a blank one.
  if (!mounted) return null;
  return <>{money.currency}</>;
}

function ThemeValue() {
  const mounted = useHydrated();
  const { theme } = useTheme();
  if (!mounted) return null;
  const mode = theme === "light" ? "Light" : theme === "dark" ? "Dark" : "System";
  return (
    <>
      {PALETTE_LABEL[currentPalette()]} · {mode}
    </>
  );
}

/**
 * How many sign-ins this account has (Privy's linked accounts). Two or more
 * means there's a backup; one means there isn't. Zero is a test wallet or
 * not loaded: say nothing rather than guess.
 */
function backupState(methods: readonly string[]): "backed-up" | "single" | null {
  if (methods.length >= 2) return "backed-up";
  if (methods.length === 1) return "single";
  return null;
}

/** Share Splashz: the phone's share sheet, else copy the link. No rewards. */
function ShareRow() {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  async function share() {
    const url = window.location.origin;
    const text = "Pay with USDC on Solana with Splashz. Splashz never holds your money.";
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Splashz", text, url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
      window.setTimeout(() => setStatus("idle"), 2000);
    } catch {
      setStatus("failed");
    }
  }
  return (
    <Row
      onClick={() => void share()}
      tone="blue"
      icon={<ShareNetwork size={20} weight="fill" />}
      title="Share Splashz"
      hint="Send friends the link"
      value={
        <span aria-live="polite" className={status === "copied" ? "font-semibold text-green" : undefined}>
          {status === "copied" ? "Link copied" : status === "failed" ? "Couldn't copy" : ""}
        </span>
      }
    />
  );
}

/** Theme, Zeke, Home, Share, What's next, More and About: signed in or out. */
function AppList({ version }: { version: string }) {
  const [about, setAbout] = useState(false);
  const [widgets, setWidgets] = useState(false);
  const floating = useFloatingZeke();
  // Which Solana the app is pointed at, in words. Never the variable name:
  // tests/e2e/copy.spec.ts forbids NEXT_PUBLIC_* reaching the screen, and it
  // would mean nothing to the person reading it anyway.
  const network = publicConfig.cluster === "mainnet-beta" ? "Solana mainnet" : "Solana devnet";
  return (
    <section data-rise className="flex flex-col gap-2" aria-labelledby="me-app">
      <ListTitle id="me-app">App</ListTitle>
      <GlassCard rise={false} className="px-4 py-1">
        <Row first href="/me/theme" tone="ink" icon={<Palette size={20} weight="fill" />} title="Theme" hint="Clean, Lime, Midnight or Coral · light or dark" value={<ThemeValue />} />
        <Row
          href="/me/currency"
          tone="green"
          icon={<CurrencyCircleDollar size={20} weight="fill" />}
          title="Display currency"
          hint="What amounts are counted in on screen"
          value={<CurrencyValue />}
        />
        {/* D47: the header already has Ask Zeke everywhere, so this is a
            preference, not a feature. Off until someone asks for it. */}
        <SwitchRow
          tone="violet"
          icon={<Sparkle size={20} weight="fill" />}
          title="Floating Ask Zeke"
          hint="A Zeke button in thumb reach. Zeke drafts; you check and sign"
          checked={floating}
          onChange={setFloatingZeke}
        />
        <Row onClick={() => setWidgets(true)} tone="gold" icon={<SquaresFour size={20} weight="fill" />} title="Customize home" hint="Which widgets Home shows, saved on this device" />
        <ShareRow />
        <WhatsNextRow />
        <Row href="/more" tone="teal" icon={<DotsNine size={20} weight="bold" />} title="More" hint="Every part of Splashz in one place" />
        <Row onClick={() => setAbout(true)} tone="ink" icon={<Info size={20} weight="fill" />} title="About" value={<span className="tabular">v{version}</span>} />
        <Row tone="blue" icon={<Globe size={20} weight="fill" />} title="Network" hint="Where your payments settle" value={network} />
      </GlassCard>
      <AboutSheet open={about} onClose={() => setAbout(false)} version={version} />
      <EditWidgetsSheet open={widgets} onClose={() => setWidgets(false)} />
    </section>
  );
}

export function MeScreen({ version }: { version: string }) {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const me = useJson<{ wallet?: string; handle: string | null; displayName?: string | null }>(address ? `/api/me?wallet=${address}` : null);
  const handle = me.data?.handle ?? null;
  const displayName = me.data?.displayName ?? null;
  const backup = backupState(wallet.signInMethods);
  const [editingName, setEditingName] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [payments, setPayments] = useState(false);

  if (!address) {
    return (
      <>
        <GlassCard data-rise strong className="flex flex-col items-start gap-3 p-5">
          <ArtHero name="settings" />
          <h2 className="text-[20px] font-bold">Sign in to see your profile</h2>
          <p className="text-[15px] text-sub">Your @handle, wallet and settings. Splashz never holds your money.</p>
          {wallet.configured ? (
            <PillButton onClick={wallet.login}>Sign in</PillButton>
          ) : (
            <p className="text-[13px] text-sub">Sign-in isn&apos;t available right now. Try again in a few minutes.</p>
          )}
        </GlassCard>
        <AppList version={version} />
      </>
    );
  }

  return (
    <>
      {/* Profile header: photo, name, wallet, real status only. */}
      <section data-rise aria-label="Your profile" className="flex flex-col items-center px-2 pt-2 text-center">
        <Link href="/me/photo" aria-label="Change profile photo" className="press relative rounded-full">
          <span className="block rounded-full p-1" style={{ background: "var(--surface)", boxShadow: "0 0 0 1px var(--line), var(--shadow)" }}>
            <ProfileAvatar handle={handle} address={address} size={96} />
          </span>
          <span
            className="btn-primary absolute bottom-0 right-0 grid h-9 w-9 place-items-center rounded-full border-[3px]"
            style={{ borderColor: "var(--bg-base)" }}
            aria-hidden="true"
          >
            <Camera size={16} weight="fill" />
          </span>
        </Link>

        {me.loading ? (
          <div className="mt-4 h-8 w-32 animate-pulse rounded-lg" style={{ background: "var(--chip-neutral-bg)" }} />
        ) : (
          <div className="mt-3 flex items-center justify-center gap-0.5">
            {displayName || handle ? <p className="min-w-0 break-words text-[26px] font-bold tracking-tight">{displayName ?? `@${handle}`}</p> : null}
            {displayName ? (
              <button type="button" onClick={() => setEditingName(true)} aria-label="Edit name" className="press grid h-11 w-11 shrink-0 place-items-center rounded-full text-sub">
                <PencilSimple size={18} />
              </button>
            ) : null}
          </div>
        )}

        {!me.loading && (!handle || !displayName) ? (
          <div className="flex flex-wrap items-center justify-center gap-x-1">
            {!handle ? (
              <button type="button" onClick={() => setClaiming(true)} className="press min-h-11 rounded-full px-3 text-[15px] font-semibold text-teal">
                Get your @handle
              </button>
            ) : null}
            {!displayName ? (
              <button type="button" onClick={() => setEditingName(true)} className="press min-h-11 rounded-full px-3 text-[15px] font-semibold text-teal">
                Add your name
              </button>
            ) : null}
          </div>
        ) : null}

        <p className="flex items-center gap-1 text-[14px] text-sub">
          {handle && displayName ? (
            <>
              <span>@{handle}</span>
              <span aria-hidden="true">·</span>
            </>
          ) : null}
          <span className="tabular" title={address}>
            {shortAddress(address)}
          </span>
          <CopyAddress address={address} />
        </p>

        <div className="flex flex-wrap justify-center gap-x-2">
          <StatusChip href="/me/security" tone="green" icon={<Key size={14} weight="fill" />}>
            Your keys
          </StatusChip>
          {backup === "backed-up" ? (
            <StatusChip tone="green" icon={<ShieldCheck size={14} weight="fill" />}>
              Backed up
            </StatusChip>
          ) : null}
        </div>
      </section>

      <nav aria-labelledby="me-account" className="flex flex-col gap-2" data-rise>
        <ListTitle id="me-account">Account</ListTitle>
        <GlassCard rise={false} className="px-4 py-1">
          <Row
            first
            href="/me/security"
            tone="teal"
            icon={<ShieldCheck size={20} weight="fill" />}
            title="Security"
            hint="Sign-in methods, export key, backup"
            value={
              backup === "backed-up" ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-green">
                  <span className="h-2 w-2 rounded-full" style={{ background: "var(--green-text)" }} aria-hidden="true" />
                  Backed up
                </span>
              ) : backup === "single" ? (
                <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: "var(--gold-text)" }}>
                  <span className="h-2 w-2 rounded-full" style={{ background: "var(--gold-text)" }} aria-hidden="true" />
                  Add a backup
                </span>
              ) : undefined
            }
          />
          <Row onClick={() => setPayments(true)} tone="blue" icon={<CreditCard size={20} weight="fill" />} title="Payment settings" hint="Daily limit, linked wallet, recipients" />
          <Row href="/history" tone="green" icon={<ClockCounterClockwise size={20} weight="bold" />} title="Transaction history" hint="Every payment you have made and received" />
          <Row href="/me/sns" tone="violet" icon={<Tag size={20} weight="fill" />} title="Get your .sns name" hint={`Friends pay ${handle ?? "yourname"}.sns instead of a 44-character address`} />
          <Row href="/business" tone="gold" icon={<Briefcase size={20} weight="fill" />} title="Splashz for business" hint="Take orders and payments at your shop" value={<TagChip tone="green">New</TagChip>} />
        </GlassCard>
      </nav>

      <AppList version={version} />

      {wallet.configured && !wallet.userId?.startsWith("watch:") ? (
        <PillButton data-rise variant="secondary" size="lg" onClick={() => void wallet.logout()}>
          <SignOut size={20} /> Sign out
        </PillButton>
      ) : null}

      <p data-rise className="px-1 text-center text-[13px] text-sub">
        Splashz never holds your money. Your wallet and keys are yours.
      </p>

      <NameSheet key={displayName ?? ""} open={editingName} current={displayName} onClose={() => setEditingName(false)} onSaved={me.reload} />
      <HandleSheet open={claiming} onClose={() => setClaiming(false)} onSaved={me.reload} />
      <PaymentSheet open={payments} onClose={() => setPayments(false)} />
    </>
  );
}
