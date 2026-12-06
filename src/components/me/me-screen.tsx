"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  Camera,
  CaretRight,
  Check,
  Copy,
  Gift,
  IdentificationCard,
  Key,
  Lightning,
  Palette,
  PencilSimple,
  ShieldCheck,
  SignOut,
  Tag,
  UserCircle,
} from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { ProfileAvatar } from "@/components/me/avatar";
import { useCryptoDetails } from "@/components/me/device-store";
import { shortAddress } from "@/components/me/profile";
import { HandleSheet, NameSheet } from "@/components/me/profile-sheets";
import { Switch } from "@/components/me/switch";
import { SoonChip, TagChip } from "@/components/grow/bits";
import { PAY_FROM_EARN } from "@/lib/yields";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useJson } from "@/lib/client/hooks";
import { cn } from "@/lib/cn";

function Row({
  href,
  tone,
  icon,
  title,
  hint,
  badge,
  first,
}: {
  href?: string;
  tone: OrbTone;
  icon: React.ReactNode;
  title: string;
  hint?: string;
  badge?: React.ReactNode;
  first?: boolean;
}) {
  const inner = (
    <>
      <Orb tone={tone} size="md">
        {icon}
      </Orb>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold">{title}</span>
        {hint ? <span className="block text-[13px] text-sub">{hint}</span> : null}
      </span>
      {badge}
      {href ? <CaretRight size={16} className="shrink-0 text-sub" aria-hidden="true" /> : null}
    </>
  );
  const cls = cn("flex min-h-16 items-center gap-3 py-3", !first && "border-t border-line");
  return href ? (
    <Link href={href} className={cn("press", cls)}>
      {inner}
    </Link>
  ) : (
    <div className={cls} aria-disabled="true">
      {inner}
    </div>
  );
}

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

export function MeScreen() {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const me = useJson<{ wallet?: string; handle: string | null; displayName?: string | null }>(address ? `/api/me?wallet=${address}` : null);
  const handle = me.data?.handle ?? null;
  const displayName = me.data?.displayName ?? null;
  const [details, setDetails] = useCryptoDetails();
  const [editingName, setEditingName] = useState(false);
  const [claiming, setClaiming] = useState(false);

  if (!address) {
    return (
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
        <div className="mt-1 flex flex-wrap gap-2">
          <PillLink href="/me/theme" variant="secondary">
            Theme
          </PillLink>
          <PillLink href="/more" variant="secondary">
            More
          </PillLink>
        </div>
      </GlassCard>
    );
  }

  return (
    <>
      <GlassCard strong className="flex flex-col items-center gap-2 p-5 text-center">
        <div className="relative">
          <ProfileAvatar handle={handle} address={address} />
          <Link
            href="/me/photo"
            aria-label="Change profile photo"
            className="press btn-primary absolute -bottom-1 -right-1 grid h-11 w-11 place-items-center rounded-full border-2"
            style={{ borderColor: "var(--surface-2)" }}
          >
            <Camera size={18} weight="fill" />
          </Link>
        </div>
        {me.loading ? (
          <div className="mt-2 h-7 w-28 animate-pulse rounded-lg" style={{ background: "var(--chip-neutral-bg)" }} />
        ) : (
          <div className="mt-2 flex items-center justify-center gap-1">
            {displayName || handle ? (
              <p className="min-w-0 break-words text-[24px] font-bold tracking-tight">{displayName ?? `@${handle}`}</p>
            ) : null}
            {displayName ? (
              <button type="button" onClick={() => setEditingName(true)} aria-label="Edit name" className="press grid h-11 w-11 shrink-0 place-items-center rounded-full text-sub">
                <PencilSimple size={18} />
              </button>
            ) : (
              <button type="button" onClick={() => setEditingName(true)} className="press min-h-11 shrink-0 rounded-full px-3 text-[14px] font-semibold text-teal">
                Add your name
              </button>
            )}
          </div>
        )}
        {!me.loading && !handle ? (
          <button type="button" onClick={() => setClaiming(true)} className="press min-h-11 rounded-full px-3 text-[16px] font-semibold text-teal">
            Get your @handle
          </button>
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
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/me/verify" className="press inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
            <IdentificationCard size={16} weight="fill" /> ID not verified
          </Link>
          <Link href="/me/security" className="press inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold" style={{ background: "var(--chip-teal-bg)", color: "var(--teal-text)" }}>
            <Key size={16} weight="fill" /> Your keys
          </Link>
        </div>
      </GlassCard>

      <GlassCard className="p-4">
        <div className="flex items-start gap-3">
          <Orb tone="violet" size="md">
            <Tag size={20} weight="fill" />
          </Orb>
          <div className="flex-1">
            <p className="text-[16px] font-bold">Get your .sns name</p>
            <p className="text-[13px] text-sub">
              Friends pay <span className="font-semibold text-ink">{handle ?? "yourname"}.sns</span> instead of a 44-character address
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <PillLink href="/me/sns" variant="secondary">
            Find my name
          </PillLink>
          <span className="inline-flex min-h-11 items-center gap-2 text-[14px] text-sub">
            Link one I own <SoonChip label="Soon" />
          </span>
        </div>
      </GlassCard>

      <GlassCard className="px-4">
        <nav aria-label="Account">
          <Row first href="/me/theme" tone="ink" icon={<Palette size={20} weight="fill" />} title="Theme" hint="Clean, Lime, Midnight or Coral · light or dark" />
          <Row href="/business" tone="gold" icon={<Briefcase size={20} weight="fill" />} title="Splashz for business" hint="Take orders and payments at your shop" badge={<TagChip tone="green">New</TagChip>} />
          <Row href="/me/security" tone="teal" icon={<ShieldCheck size={20} weight="fill" />} title="Security" hint="Sign-in methods, export key, backup" />
          <Row href="/me/verify" tone="blue" icon={<IdentificationCard size={20} weight="fill" />} title="Verify once" hint="Not needed to use Splashz today" badge={<SoonChip label="Soon" />} />
          <Row tone="pink" icon={<Gift size={20} weight="fill" />} title="Invite friends" hint="Rewards" badge={<SoonChip label="Soon" />} />
        </nav>
      </GlassCard>

      <GlassCard className="px-4">
        <h2 className="pt-4 text-[14px] font-semibold text-sub">Payment settings</h2>
        <Row first tone="gold" icon={<Lightning size={20} weight="fill" />} title={PAY_FROM_EARN.title} hint={PAY_FROM_EARN.body} badge={<SoonChip label="Soon" />} />
        <div className="flex min-h-16 items-center gap-3 border-t border-line py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold">Crypto details</span>
            <span className="block text-[13px] text-sub">
              {details === "crypto" ? "On · show tokens, networks and addresses" : "Off · simple view in RM"} · saved on this phone
            </span>
          </span>
          <Switch checked={details === "crypto"} onChange={(on) => setDetails(on ? "crypto" : "simple")} label="Crypto details" />
        </div>
        <div className="flex min-h-16 items-center gap-3 border-t border-line py-3">
          <span className="flex-1">
            <span className="block text-[16px] font-semibold">Display currency</span>
            <span className="block text-[13px] text-sub">Prices by CoinGecko</span>
          </span>
          <span className="text-[15px] font-semibold">MYR</span>
        </div>
      </GlassCard>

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
    </>
  );
}
