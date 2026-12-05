"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "motion/react";
import {
  ArrowDown,
  Bank,
  Coffee,
  CreditCard,
  Microphone,
  PaperPlaneTilt,
  Paperclip,
  Plant,
  Plus,
  QrCode,
  Sparkle,
} from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { Amount } from "@/components/glass/amount";
import { RiseIn } from "@/components/glass/rise";
import { PillButton } from "@/components/glass/pill-button";
import { NetworkChip } from "@/components/shell/judge-chip";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useBalances, useJson } from "@/lib/client/hooks";
import { formatRinggit, formatUnits, RATE_SCALE } from "@/lib/money";
import { SHEET_SPRING } from "@/lib/motion";
import { cn } from "@/lib/cn";
import type { ActivityItem } from "@/lib/activity";
import { solscanTx } from "@/lib/config";

function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

const ACTIONS: Array<{ href: string; label: string; tone: OrbTone; Icon: typeof Plus }> = [
  { href: "/add", label: "Add", tone: "gold", Icon: Plus },
  { href: "/receive", label: "Receive", tone: "green", Icon: QrCode },
  { href: "/send", label: "Send", tone: "blue", Icon: PaperPlaneTilt },
  { href: "/cash-out", label: "Cash out", tone: "violet", Icon: Bank },
];

function BalanceCard({ address }: { address: string }) {
  const [unit, setUnit] = useState<"MYR" | "USD">("MYR");
  const { data, error, loading } = useBalances(address);
  const totalSen = data ? BigInt(data.totalSen) : null;
  const rate = data?.myrPerUsdc ? BigInt(data.myrPerUsdc) : null;
  // US cents = sen / rate (rate is MYR per USD, 1e8 fixed point).
  const usdCents = totalSen !== null && rate ? (totalSen * RATE_SCALE) / rate : null;

  return (
    <GlassCard strong className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-[15px] text-sub">Your money</p>
        <div role="radiogroup" aria-label="Show in" className="relative flex rounded-full p-1" style={{ background: "var(--chip-neutral-bg)" }}>
          {(["MYR", "USD"] as const).map((u) => (
            <button
              key={u}
              role="radio"
              aria-checked={unit === u}
              onClick={() => setUnit(u)}
              className={cn(
                "relative min-h-11 rounded-full px-3.5 text-[13px] font-bold",
                unit === u ? "text-[var(--btn-primary-text)]" : "text-ink",
              )}
            >
              {unit === u ? (
                <motion.span layoutId="unit-pill" className="btn-primary absolute inset-0 rounded-full" transition={SHEET_SPRING} />
              ) : null}
              <span className="relative">{u}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 min-h-[60px]">
        {loading && totalSen === null ? (
          <div className="h-[52px] w-56 animate-pulse rounded-2xl" style={{ background: "var(--chip-neutral-bg)" }} />
        ) : error && totalSen === null ? (
          <p className="text-[15px] text-red">Couldn&apos;t load your balance. {error}</p>
        ) : unit === "MYR" && totalSen !== null ? (
          <Amount sen={totalSen} countUp className="text-[52px]" />
        ) : usdCents !== null ? (
          <Amount sen={usdCents} currency="US$" countUp className="text-[52px]" />
        ) : (
          <p className="text-[15px] text-sub">US$ view needs a CoinGecko rate.</p>
        )}
      </div>
      <p className="mt-2 text-[13px] text-sub">
        {unit === "MYR" && usdCents !== null ? `≈ US$${formatUnits(usdCents, 2)} · ` : null}
        {unit === "USD" && totalSen !== null ? `≈ ${formatRinggit(totalSen)} · ` : null}
        rates by CoinGecko{data?.priceStale ? " (last good price)" : ""}
      </p>
    </GlassCard>
  );
}

function SignedOutCard({ configured, onLogin }: { configured: boolean; onLogin: () => void }) {
  return (
    <GlassCard strong className="p-5">
      <p className="text-[15px] text-sub">Your money</p>
      <p className="mt-3 text-[26px] font-semibold leading-tight tracking-tight">Pay cafés in stablecoins.</p>
      <p className="mt-1.5 text-[14px] text-sub">Splash never holds your money. It stays in your own wallet.</p>
      {configured ? (
        <PillButton className="mt-4" onClick={onLogin}>
          Sign in
        </PillButton>
      ) : (
        <p className="mt-4 rounded-2xl px-3 py-2 text-[13px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
          Sign-in isn&apos;t set up on this server (NEXT_PUBLIC_PRIVY_APP_ID).
        </p>
      )}
    </GlassCard>
  );
}

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit" });

function Activity({ address }: { address: string }) {
  const { data } = useJson<{ items: ActivityItem[] }>(`/api/activity?owner=${address}`, { refreshMs: 30_000 });
  const items = data?.items ?? [];
  return (
    <GlassCard className="px-5 py-2">
      {items.length === 0 ? (
        <p className="py-4 text-[14px] text-sub">No payments yet. Scan a café&apos;s table QR to order.</p>
      ) : (
        <ul>
          {items.slice(0, 5).map((it, i) => {
            const row = cn("flex items-center gap-3 py-3", i > 0 && "border-t border-line");
            if (it.kind === "order") {
              const o = it.order;
              return (
                <li key={o.id} className={row}>
                  <Orb tone="gold" size="md">
                    <Coffee size={20} weight="fill" />
                  </Orb>
                  <Link href={`/receipt/${o.id}`} className="min-w-0 flex-1">
                    <p className="truncate text-[16px] font-semibold">{o.shop.name}</p>
                    <p className="text-[13px] text-sub">Splash Menus · {time(it.at)}</p>
                  </Link>
                  <span className="tabular text-[17px] font-semibold">−{formatRinggit(o.totalSen, { bare: true })}</span>
                </li>
              );
            }
            if (it.kind === "deposit") {
              const checking = it.state === "checking" || it.state === "still-checking";
              const amount = it.sen !== null ? formatRinggit(BigInt(it.sen), { bare: true }) : `${formatUnits(BigInt(it.amountBase), it.decimals, 2)} ${it.symbol}`;
              return (
                <li key={it.id} className={row}>
                  <Orb tone={it.state === "rejected" ? "red" : checking ? "gold" : "green"} size="md">
                    <ArrowDown size={20} weight="bold" />
                  </Orb>
                  <Link href="/add" className="min-w-0 flex-1">
                    <p className="truncate text-[16px] font-semibold">{it.from ? `From ··${it.from}` : "Deposit"}</p>
                    <p className="text-[13px] text-sub">
                      Added · {it.symbol} · {time(it.at)}
                    </p>
                  </Link>
                  <span className="flex flex-col items-end gap-0.5">
                    <span className={cn("tabular text-[17px] font-semibold", it.state === "ready" && "text-green")}>+{amount}</span>
                    {it.state !== "ready" ? (
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                        style={{
                          background: it.state === "rejected" ? "var(--chip-red-bg)" : "var(--chip-gold-bg)",
                          color: it.state === "rejected" ? "var(--red-text)" : "var(--gold-text)",
                        }}
                      >
                        {it.state === "rejected" ? "Not accepted" : "Checking"}
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            }
            const incoming = it.kind === "received";
            const label = it.kind === "cashout" ? "Cash out" : incoming ? "Received" : "Sent";
            const amount = it.sen !== null ? formatRinggit(BigInt(it.sen), { bare: true }) : `${formatUnits(BigInt(it.amountBase), it.decimals, 2)} ${it.symbol}`;
            return (
              <li key={it.id} className={row}>
                <Orb tone={it.kind === "cashout" ? "violet" : incoming ? "green" : "blue"} size="md">
                  {it.kind === "cashout" ? <Bank size={20} weight="fill" /> : <PaperPlaneTilt size={20} weight="fill" style={incoming ? { transform: "scaleX(-1)" } : undefined} />}
                </Orb>
                <a href={it.txSig ? solscanTx(it.txSig) : undefined} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-semibold">{it.who}</p>
                  <p className="text-[13px] text-sub">
                    {label} · {it.symbol} · {time(it.at)}
                  </p>
                </a>
                <span className={cn("tabular text-[17px] font-semibold", incoming && "text-green")}>
                  {incoming ? "+" : "−"}
                  {amount}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </GlassCard>
  );
}

export function HomeScreen() {
  const wallet = useSplashWallet();
  const signedIn = wallet.authenticated && wallet.address;
  const initials = signedIn ? wallet.address!.slice(0, 2).toUpperCase() : "SP";

  return (
    <RiseIn className="flex flex-col gap-4">
      <header data-rise className="flex items-center gap-3 pt-1">
        <span className="orb orb-teal h-12 w-12 text-[16px] font-bold" aria-hidden="true">
          {initials}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-sub">{greeting()}</p>
          <p className="truncate text-[18px] font-bold tracking-tight">
            {signedIn ? `${wallet.address!.slice(0, 4)}…${wallet.address!.slice(-4)}` : "Welcome to Splash"}
          </p>
        </div>
        <NetworkChip />
      </header>

      <div data-rise>
        {signedIn ? <BalanceCard address={wallet.address!} /> : <SignedOutCard configured={wallet.configured} onLogin={wallet.login} />}
      </div>

      <nav data-rise aria-label="Money actions" className="grid grid-cols-4 gap-2">
        {ACTIONS.map(({ href, label, tone, Icon }) => (
          <Link key={href} href={href} className="press flex flex-col items-center gap-2 py-1">
            <Orb tone={tone} size="lg">
              <Icon size={26} weight="bold" />
            </Orb>
            <span className="text-[14px] font-semibold">{label}</span>
          </Link>
        ))}
      </nav>

      <Link data-rise href="/zeke" className="glass press flex min-h-[60px] items-center gap-3 rounded-full py-2 pl-2 pr-2" style={{ borderRadius: 999 }}>
        <Orb tone="violet" size="sm">
          <Sparkle size={18} weight="fill" />
        </Orb>
        <span className="flex-1 truncate text-[15px] text-sub">Ask Zeke: &ldquo;pay Aisyah RM50&rdquo;</span>
        <span className="btn-secondary grid h-11 w-11 place-items-center rounded-full" aria-hidden="true">
          <Microphone size={20} />
        </span>
        <span className="btn-primary grid h-11 w-11 place-items-center rounded-full" aria-hidden="true">
          <Paperclip size={20} />
        </span>
      </Link>

      <div data-rise className="grid grid-cols-2 gap-3">
        <Link href="/grow" className="glass press flex items-center gap-3 p-4">
          <Orb tone="green" size="md">
            <Plant size={20} weight="fill" />
          </Orb>
          <span>
            <span className="block text-[13px] text-sub">Grow</span>
            <span className="block text-[16px] font-bold leading-tight">Earn on USDC</span>
          </span>
        </Link>
        <Link href="/card" className="glass press flex items-center gap-3 p-4">
          <Orb tone="ink" size="md">
            <CreditCard size={20} weight="fill" />
          </Orb>
          <span>
            <span className="block text-[13px] text-sub">Splash Card</span>
            <span className="block text-[16px] font-bold leading-tight">Coming soon</span>
          </span>
        </Link>
      </div>

      {signedIn ? (
        <div data-rise>
          <Activity address={wallet.address!} />
        </div>
      ) : null}

      <p data-rise className="px-1 text-center text-[12px] text-faint">
        Price data by CoinGecko · Splash never holds your money
      </p>
    </RiseIn>
  );
}
