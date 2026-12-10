"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AddressBook,
  CurrencyCircleDollar,
  Eye,
  Gauge,
  GearSix,
  HandCoins,
  Headset,
  Key,
  Lightning,
  LinkSimple,
  Question,
  ShieldCheck,
  Sparkle,
} from "@/components/icons";
import { Sheet } from "@/components/glass/sheet";
import { PillButton } from "@/components/glass/pill-button";
import { SoonChip } from "@/components/grow/bits";
import { Row } from "@/components/me/me-list";
import { ringgitShort } from "@/components/me/profile";
import { dailyCapSen } from "@/lib/limits";
import { publicConfig } from "@/lib/config";
import { PAY_FROM_EARN } from "@/lib/yields";
import { zekeHref } from "@/lib/zeke/context";

const ROUND = "glass press grid h-11 w-11 shrink-0 place-items-center rounded-full";

/** Me's header buttons: Help (a sheet) and Settings (Security), beside Ask Zeke. */
export function MeHeaderActions() {
  const [help, setHelp] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setHelp(true)} aria-label="Help" className={ROUND} style={{ borderRadius: 999 }}>
        <Question size={20} />
      </button>
      <Link href="/me/security" aria-label="Settings" className={ROUND} style={{ borderRadius: 999 }}>
        <GearSix size={20} />
      </Link>
      <HelpSheet open={help} onClose={() => setHelp(false)} />
    </>
  );
}

function SheetHeading({ title, body }: { title: string; body?: string }) {
  return (
    <div className="mb-1">
      <p className="text-[20px] font-bold tracking-tight">{title}</p>
      {body ? <p className="mt-1 text-[14px] text-sub">{body}</p> : null}
    </div>
  );
}

function HelpSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Help">
      <SheetHeading title="Help" body="Ask Zeke about a payment, Earn or your wallet." />
      <div>
        <Row first href={zekeHref("/me")} tone="accent" icon={<Sparkle size={20} weight="fill" />} title="Ask Zeke" hint="Answers in plain words" />
        <Row href="/me/security" tone="teal" icon={<Key size={20} weight="fill" />} title="Your keys and recovery" hint="Sign-in methods, backup, export key" />
        <Row tone="ink" icon={<Headset size={20} weight="fill" />} title="Contact support" hint="Chat with a person" value={<SoonChip />} />
      </div>
      <p className="mt-2 px-1 text-[13px] text-sub">Splashz will never ask for your private key.</p>
      <PillButton variant="ghost" className="mt-2 w-full" onClick={onClose}>
        Close
      </PillButton>
    </Sheet>
  );
}

/**
 * Payment settings: the ones that exist today (daily limit, linked wallet,
 * saved recipients, display currency) and the ones still to come, labelled.
 */
export function PaymentSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const cap = ringgitShort(dailyCapSen(publicConfig.cluster));
  return (
    <Sheet open={open} onClose={onClose} title="Payment settings">
      <SheetHeading title="Payment settings" body="You approve every payment. Nothing leaves your wallet until you confirm." />
      <div>
        <Row first href="/me/verify" tone="blue" icon={<Gauge size={20} weight="fill" />} title="Daily limit" hint="Verify once to raise it (coming soon)" value={`${cap} a day`} />
        <Row href="/add/link" tone="violet" icon={<LinkSimple size={20} weight="bold" />} title="Link your wallet" hint="Phantom or another wallet you own" />
        <Row href="/recipients" tone="green" icon={<AddressBook size={20} weight="fill" />} title="Recipients" hint="People and wallets you've saved" />
        <Row tone="ink" icon={<CurrencyCircleDollar size={20} weight="fill" />} title="Display currency" hint="Prices by CoinGecko" value={<span className="font-semibold text-ink">MYR</span>} />
        <Row tone="gold" icon={<Lightning size={20} weight="fill" />} title={PAY_FROM_EARN.title} hint={PAY_FROM_EARN.body} value={<SoonChip label="Soon" />} />
        {/* Nothing reads this view yet, so it isn't a working switch: Soon. */}
        <Row tone="teal" icon={<Eye size={20} weight="fill" />} title="Crypto details" hint="Show tokens, networks and addresses" value={<SoonChip label="Soon" />} />
        <Row href="/zeke/allowance" tone="violet" icon={<HandCoins size={20} weight="fill" />} title="Zeke's allowance" hint="Zeke drafts; you approve" value={<SoonChip label="Soon" />} />
      </div>
      <PillButton variant="ghost" className="mt-2 w-full" onClick={onClose}>
        Close
      </PillButton>
    </Sheet>
  );
}

/** About Splashz: the version from package.json and the facts that don't change. */
export function AboutSheet({ open, onClose, version }: { open: boolean; onClose: () => void; version: string }) {
  const network = publicConfig.cluster === "mainnet-beta" ? "Solana mainnet" : "Solana devnet";
  return (
    <Sheet open={open} onClose={onClose} title="About Splashz">
      <SheetHeading title="About Splashz" body="By Move Labs Tech Sdn Bhd, Malaysia." />
      <dl className="mt-2">
        {[
          ["Version", version],
          ["Network", network],
          ["Prices", "Price data by CoinGecko"],
          ["Icons", "Solar by 480 Design, CC BY 4.0"],
        ].map(([k, v], i) => (
          <div key={k} className={i > 0 ? "flex min-h-12 items-center justify-between gap-3 border-t border-line" : "flex min-h-12 items-center justify-between gap-3"}>
            <dt className="text-[15px] text-sub">{k}</dt>
            <dd className="tabular text-right text-[15px] font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 flex items-start gap-2 rounded-2xl px-4 py-3 text-[14px]" style={{ background: "var(--surface-2)" }}>
        <ShieldCheck size={18} weight="fill" className="mt-0.5 shrink-0 text-sub" aria-hidden="true" />
        <span>Splashz never holds your money. Every payment is a transaction you sign in your own wallet.</span>
      </p>
      <PillButton variant="ghost" className="mt-2 w-full" onClick={onClose}>
        Close
      </PillButton>
    </Sheet>
  );
}
