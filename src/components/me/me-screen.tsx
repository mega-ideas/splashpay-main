"use client";

import { useState } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  Bell,
  Briefcase,
  Camera,
  Check,
  ClockCounterClockwise,
  Copy,
  CreditCard,
  DotsNine,
  Gift,
  IdentificationCard,
  Info,
  Key,
  Palette,
  PencilSimple,
  ShareNetwork,
  ShieldCheck,
  SignOut,
  Star,
  Tag,
  UserCircle,
  UsersThree,
} from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { ProfileAvatar } from "@/components/me/avatar";
import { ListTitle, Row, StatusChip } from "@/components/me/me-list";
import { AboutSheet, PaymentSheet } from "@/components/me/me-sheets";
import { shortAddress } from "@/components/me/profile";
import { HandleSheet, NameSheet } from "@/components/me/profile-sheets";
import { SoonChip, TagChip } from "@/components/grow/bits";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { currentPalette } from "@/lib/client/palette";
import { useJson } from "@/lib/client/hooks";
import { useHydrated } from "@/lib/client/storage";
import { PALETTE_LABEL } from "@/lib/prefs";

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

/** Theme, Community, Share, More and About: shown signed in or out. */
function AppList({ version }: { version: string }) {
  const [about, setAbout] = useState(false);
  return (
    <section data-rise className="flex flex-col gap-2" aria-labelledby="me-app">
      <ListTitle id="me-app">App</ListTitle>
      <GlassCard rise={false} className="px-4 py-1">
        <Row first href="/me/theme" tone="ink" icon={<Palette size={20} weight="fill" />} title="Theme" hint="Clean, Lime, Midnight or Coral · light or dark" value={<ThemeValue />} />
        <Row tone="pink" icon={<UsersThree size={20} weight="fill" />} title="Community" value={<SoonChip />} />
        <ShareRow />
        <Row href="/more" tone="teal" icon={<DotsNine size={20} weight="bold" />} title="More" hint="Every part of Splashz in one place" />
        <Row onClick={() => setAbout(true)} tone="ink" icon={<Info size={20} weight="fill" />} title="About" value={<span className="tabular">v{version}</span>} />
      </GlassCard>
      <AboutSheet open={about} onClose={() => setAbout(false)} version={version} />
    </section>
  );
}

/** Splashz has no referral programme: the card says so and the button is disabled. */
function InviteCard() {
  return (
    <section
      data-rise
      aria-labelledby="me-invite"
      className="glass relative flex items-center gap-4 overflow-hidden p-5"
      style={{ background: "linear-gradient(135deg, var(--accent-soft) 0%, var(--surface) 78%)" }}
    >
      <div className="min-w-0 flex-1">
        <SoonChip />
        <h2 id="me-invite" className="mt-2 text-[19px] font-bold leading-tight tracking-tight">
          Invite friends
        </h2>
        <p className="mt-1 text-[14px] text-sub">Invites aren&apos;t open yet, and there are no rewards. You can still share Splashz below.</p>
        <PillButton disabled className="mt-3">
          Invite · coming soon
        </PillButton>
      </div>
      <Orb tone="accent" size="xl" className="shrink-0">
        <Gift size={40} weight="fill" />
      </Orb>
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
          <Orb tone="teal" size="lg">
            <UserCircle size={28} weight="fill" />
          </Orb>
          <h2 className="text-[20px] font-bold">Sign in to see your profile</h2>
          <p className="text-[15px] text-sub">Your @handle, wallet and settings. Splashz never holds your money.</p>
          {wallet.configured ? (
            <PillButton onClick={wallet.login}>Sign in</PillButton>
          ) : (
            <p className="text-[13px] text-sub">Sign-in isn&apos;t set up on this deployment (NEXT_PUBLIC_PRIVY_APP_ID).</p>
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
          <StatusChip href="/me/verify" tone="gold" icon={<IdentificationCard size={14} weight="fill" />}>
            ID not verified
          </StatusChip>
        </div>
      </section>

      <InviteCard />

      <nav aria-labelledby="me-account" className="flex flex-col gap-2" data-rise>
        <ListTitle id="me-account">Account</ListTitle>
        <GlassCard rise={false} className="px-4 py-1">
          <Row first tone="gold" icon={<Star size={20} weight="fill" />} title="Points" value={<SoonChip />} />
          <Row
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
          <Row href="/assets" tone="green" icon={<ClockCounterClockwise size={20} weight="bold" />} title="Transaction history" hint="Activity for each of your assets" />
          <Row tone="violet" icon={<Bell size={20} weight="fill" />} title="Notifications" hint="Alerts for payments in and out" value={<SoonChip />} />
          <Row href="/me/sns" tone="violet" icon={<Tag size={20} weight="fill" />} title="Get your .sns name" hint={`Friends pay ${handle ?? "yourname"}.sns instead of a 44-character address`} />
          <Row href="/me/verify" tone="blue" icon={<IdentificationCard size={20} weight="fill" />} title="Verify once" hint="Not needed to use Splashz today" value={<SoonChip label="Soon" />} />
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
