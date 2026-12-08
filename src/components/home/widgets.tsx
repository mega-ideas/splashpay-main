"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import { ArrowDown, ArrowRight, ArrowUp, ChartLineUp, CreditCard, Handshake, Plant, Storefront } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { Switch } from "@/components/me/switch";
import { CoinBadge } from "@/components/market/coin-badge";
import { useJson } from "@/lib/client/hooks";
import { formatBps } from "@/lib/earn";
import { coinHref, formatPct, formatPrice, trendOf, type MarketListResponse } from "@/lib/market";
import { JUPITER_LEND_USDC, asOfText, type YieldsResponse } from "@/lib/yields";
import { cn } from "@/lib/cn";

/* ------------------------------------------------------------------ */
/* Which widgets Home shows, and in what order (saved on this device). */
/* ------------------------------------------------------------------ */

export type WidgetId = "zeke" | "discover" | "activity" | "shops" | "earn" | "coins" | "p2p";

export const WIDGETS: Record<WidgetId, { title: string; note: string; on: boolean; signedInOnly?: boolean }> = {
  zeke: { title: "Ask Zeke", note: "Type, speak or upload", on: true },
  discover: {
    title: "Discover",
    note: "Earn, Trade, Shops and Card",
    on: true,
  },
  activity: {
    title: "Recent activity",
    note: "Your last payments",
    on: true,
    signedInOnly: true,
  },
  shops: { title: "Shops on Splashz", note: "Order at the table", on: true },
  earn: { title: "Earn rate", note: "Today's variable USDC rate", on: true },
  coins: { title: "Coins today", note: "Prices by CoinGecko", on: true },
  p2p: { title: "P2P market", note: "Coming soon", on: false },
};
const ORDER = Object.keys(WIDGETS) as WidgetId[];

export const HOME_WIDGETS_KEY = "splashz-home-widgets:v1";
export interface WidgetPref {
  id: WidgetId;
  on: boolean;
}

const DEFAULTS: WidgetPref[] = ORDER.map((id) => ({ id, on: WIDGETS[id].on }));
const listeners = new Set<() => void>();
let cache: { raw: string | null; prefs: WidgetPref[] } | null = null;

/** Saved prefs merged with the defaults: unknown ids dropped, new widgets added at the end. */
export function parseWidgetPrefs(raw: string | null): WidgetPref[] {
  let saved: unknown = null;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    saved = null;
  }
  if (!Array.isArray(saved)) return DEFAULTS;
  const seen = new Set<WidgetId>();
  const out: WidgetPref[] = [];
  for (const p of saved) {
    const id = (p as WidgetPref | null)?.id;
    if (typeof id !== "string" || !(id in WIDGETS) || seen.has(id as WidgetId)) continue;
    seen.add(id as WidgetId);
    out.push({ id: id as WidgetId, on: Boolean((p as WidgetPref).on) });
  }
  for (const d of DEFAULTS) if (!seen.has(d.id)) out.push(d);
  return out;
}

function readPrefs(): WidgetPref[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(HOME_WIDGETS_KEY);
  } catch {
    /* storage off: defaults */
  }
  if (!cache || cache.raw !== raw) cache = { raw, prefs: parseWidgetPrefs(raw) };
  return cache.prefs;
}

export function saveWidgetPrefs(prefs: WidgetPref[]) {
  try {
    localStorage.setItem(HOME_WIDGETS_KEY, JSON.stringify(prefs));
  } catch {
    /* storage off: kept until reload */
    cache = { raw: JSON.stringify(prefs), prefs };
  }
  listeners.forEach((l) => l());
}

export function useWidgetPrefs(): WidgetPref[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    readPrefs,
    () => DEFAULTS,
  );
}

/* ------------------------------------------------------------------ */
/* Edit widgets                                                        */
/* ------------------------------------------------------------------ */

export function EditWidgetsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const saved = useWidgetPrefs();
  const [draft, setDraft] = useState<WidgetPref[] | null>(null);
  const list = draft ?? saved;
  const close = () => {
    setDraft(null);
    onClose();
  };
  const done = () => {
    saveWidgetPrefs(list);
    close();
  };
  const move = (i: number, by: -1 | 1) => {
    const next = [...list];
    const j = i + by;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j]!, next[i]!];
    setDraft(next);
  };
  return (
    <Sheet open={open} onClose={close} title="Edit widgets">
      <div className="flex flex-col gap-4">
        <div>
          <h3 className="text-[22px] font-bold leading-tight tracking-tight">Edit widgets</h3>
          <p className="mt-1 text-[14px] text-sub">Choose what Home shows and move it up or down. Saved on this device.</p>
        </div>
        <ul className="flex flex-col">
          {list.map((p, i) => (
            <li key={p.id} className={cn("flex min-h-16 items-center gap-2 py-1.5", i > 0 && "border-t border-line")}>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold">{WIDGETS[p.id].title}</span>
                <span className="block text-[13px] text-sub">{WIDGETS[p.id].note}</span>
              </span>
              <button
                type="button"
                onClick={() => move(i, -1)}
                disabled={i === 0}
                aria-label={`Move ${WIDGETS[p.id].title} up`}
                className="press grid h-11 w-11 place-items-center rounded-full text-sub disabled:opacity-30"
              >
                <ArrowUp size={18} />
              </button>
              <button
                type="button"
                onClick={() => move(i, 1)}
                disabled={i === list.length - 1}
                aria-label={`Move ${WIDGETS[p.id].title} down`}
                className="press grid h-11 w-11 place-items-center rounded-full text-sub disabled:opacity-30"
              >
                <ArrowDown size={18} />
              </button>
              <Switch checked={p.on} label={`Show ${WIDGETS[p.id].title}`} onChange={(on) => setDraft(list.map((q) => (q.id === p.id ? { ...q, on } : q)))} />
            </li>
          ))}
        </ul>
        <div className="flex gap-2.5">
          <PillButton variant="secondary" size="lg" className="flex-1" onClick={() => setDraft(DEFAULTS)}>
            Reset
          </PillButton>
          <PillButton size="lg" className="flex-[1.5]" onClick={done}>
            Done
          </PillButton>
        </div>
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Widgets                                                             */
/* ------------------------------------------------------------------ */

function useUsdcRate() {
  const y = useJson<YieldsResponse>("/api/yields");
  const v = y.data?.vaults.find((x) => x.slug === JUPITER_LEND_USDC);
  return {
    bps: v?.apyBps ?? null,
    asOf: v?.asOf ?? y.data?.asOf ?? null,
    error: y.error,
  };
}

interface Slide {
  href: string;
  kicker: string;
  title: string;
  body: string;
  bg: string;
  tone: OrbTone;
  Icon: typeof Plant;
}

/** Swipeable cards to the big parts of the app. Every one opens a real screen. */
export function DiscoverWidget() {
  const rate = useUsdcRate();
  const slides: Slide[] = [
    {
      href: "/grow",
      kicker: "Earn",
      title: "Grow your stablecoins",
      body: rate.bps !== null ? `USDC today ${formatBps(rate.bps)} a year · variable · Jupiter Lend` : "Variable rate on USDC with Jupiter Lend",
      bg: "var(--chip-teal-bg)",
      tone: "teal",
      Icon: Plant,
    },
    {
      href: "/trade",
      kicker: "Trade",
      title: "Spot or perpetual",
      body: "Shariah-screened spot coins, or perpetuals for experienced traders",
      bg: "var(--chip-violet-bg)",
      tone: "violet",
      Icon: ChartLineUp,
    },
    {
      href: "/shops",
      kicker: "Pay",
      title: "Order at the table",
      body: "Scan a café's table QR, order and pay in USDC or MYRC",
      bg: "var(--chip-gold-bg)",
      tone: "gold",
      Icon: Storefront,
    },
    {
      href: "/card",
      kicker: "Card · concept",
      title: "Design your card",
      body: "Pick a colour and join the waitlist. Sample data only",
      bg: "var(--chip-pink-bg)",
      tone: "pink",
      Icon: CreditCard,
    },
  ];
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const onScroll = () => {
    const el = strip.current;
    if (!el) return;
    setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth * 0.86)));
  };
  return (
    <section data-rise aria-labelledby="discover" className="flex flex-col gap-2">
      <h2 id="discover" className="px-1 text-[17px] font-semibold tracking-tight">
        Discover
      </h2>
      <div ref={strip} onScroll={onScroll} className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4">
        {slides.map(({ href, kicker, title, body, bg, tone, Icon }) => (
          <Link
            key={href}
            href={href}
            className="press relative flex min-h-[168px] w-[86%] shrink-0 snap-center flex-col rounded-[26px] p-5"
            style={{ background: bg }}
          >
            <span className="text-[13px] font-semibold text-sub">{kicker}</span>
            <span className="mt-1 max-w-[70%] text-[22px] font-bold leading-[1.15] tracking-tight">{title}</span>
            <span className="mt-auto max-w-[72%] pt-3 text-[13px] text-sub">{body}</span>
            {/* Decorative: the section's icon on two soft rings. */}
            <span
              className="pointer-events-none absolute bottom-2 right-2 grid h-[100px] w-[100px] place-items-center rounded-full"
              style={{ background: "var(--surface)", opacity: 0.55 }}
              aria-hidden="true"
            />
            <span className="pointer-events-none absolute bottom-5 right-5" aria-hidden="true">
              <Orb tone={tone} size="lg">
                <Icon size={28} weight="fill" />
              </Orb>
            </span>
          </Link>
        ))}
      </div>
      <div className="flex justify-center gap-1.5" aria-hidden="true">
        {slides.map((s, i) => (
          <span
            key={s.href}
            className="h-1.5 rounded-full transition-all"
            style={{
              width: i === at ? 18 : 6,
              background: i === at ? "var(--text)" : "var(--line)",
            }}
          />
        ))}
      </div>
    </section>
  );
}

export function EarnWidget() {
  const rate = useUsdcRate();
  return (
    <Link data-rise href="/grow" className="glass press flex items-center gap-3 p-4">
      <Orb tone="teal" size="md">
        <Plant size={22} weight="fill" />
      </Orb>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-sub">USDC on Jupiter Lend</span>
        <span className="block text-[13px] text-sub">variable · DeFiLlama{asOfText(rate.asOf)}</span>
      </span>
      <span className="text-right">
        <span className="tabular block text-[22px] font-bold text-green">{rate.bps !== null ? formatBps(rate.bps) : "—"}</span>
        <span className="block text-[12px] text-sub">a year</span>
      </span>
    </Link>
  );
}

export function CoinsWidget() {
  const list = useJson<MarketListResponse>("/api/market?segment=top&vs=myr", {
    refreshMs: 60_000,
  });
  const rows = (list.data?.rows ?? []).slice(0, 3);
  return (
    <section data-rise aria-labelledby="coins-today" className="flex flex-col gap-2">
      <div className="flex items-center justify-between px-1">
        <h2 id="coins-today" className="text-[17px] font-semibold tracking-tight">
          Coins today
        </h2>
        <Link href="/market" className="press flex min-h-11 items-center gap-1 text-[13px] font-semibold text-accent">
          Trade <ArrowRight size={13} weight="bold" aria-hidden="true" />
        </Link>
      </div>
      <GlassCard rise={false} className="px-2 py-1">
        {rows.length === 0 ? (
          <p className="p-3 text-[14px] text-sub">{list.error ? `Couldn't load prices. ${list.error}` : "Loading prices…"}</p>
        ) : (
          <ul>
            {rows.map((r, i) => {
              const trend = trendOf(r.change24h);
              return (
                <li key={r.id} className={cn(i > 0 && "border-t border-line")}>
                  <Link href={coinHref(r.id, "myr")} className="press flex min-h-14 items-center gap-3 px-2">
                    <CoinBadge symbol={r.symbol} image={r.image} size={34} />
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{r.name}</span>
                    <span className="text-right">
                      <span className="tabular block text-[14px] font-semibold">{formatPrice(r.price, "myr")}</span>
                      <span className={cn("tabular block text-[12px] font-semibold", trend === "up" ? "text-green" : trend === "down" ? "text-red" : "text-sub")}>
                        {formatPct(r.change24h)}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </GlassCard>
      <p className="px-1 text-[12px] text-sub">Price data by CoinGecko</p>
    </section>
  );
}

export function P2PWidget() {
  return (
    <GlassCard className="flex items-center gap-3 p-4">
      <Orb tone="blue" size="md">
        <Handshake size={22} weight="fill" />
      </Orb>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold">P2P market</span>
        <span className="block text-[13px] text-sub">Buy and sell stablecoins with people near you.</span>
      </span>
      <span className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
        Coming soon
      </span>
    </GlassCard>
  );
}
