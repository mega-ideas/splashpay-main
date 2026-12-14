"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { motion } from "motion/react";
import {
  ArrowDown,
  Bank,
  CaretRight,
  Coffee,
  Eye,
  EyeSlash,
  Microphone,
  PaperPlaneTilt,
  Paperclip,
  PencilSimple,
  QrCode,
  ShieldCheck,
  Storefront,
} from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { Amount } from "@/components/glass/amount";
import { RiseIn } from "@/components/glass/rise";
import { PillButton } from "@/components/glass/pill-button";
import { ActionTile, SectionHead } from "@/components/prism/tiles";
import { NetworkChip } from "@/components/shell/judge-chip";
import { ActivityButton } from "@/components/shell/activity-button";
import { ZekeButton } from "@/components/shell/zeke-button";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { BackupPromptSheet } from "@/components/security/backup-prompt";
import { WelcomeGate } from "@/components/onboarding/welcome-gate";
import { useBalances, useJson } from "@/lib/client/hooks";
import { cachedProofHeaders } from "@/lib/client/wallet-proof";
import { formatRinggit, formatUnits, RATE_SCALE } from "@/lib/money";
import { SHEET_SPRING } from "@/lib/motion";
import { cn } from "@/lib/cn";
import { depositTitle, type ActivityItem } from "@/lib/activity";
import { solscanTx } from "@/lib/config";
import { isTransferId, receiptPath } from "@/lib/transfers/receipt";
import { greetName } from "@/lib/greet";
import { shopSubtitle, type ShopsResponse } from "@/lib/shops";
import { CoinsWidget, DiscoverWidget, EarnWidget, EditWidgetsSheet, WIDGETS, useWidgetPrefs, type WidgetId } from "@/components/home/widgets";
import { AnimatedArt } from "@/components/blueprint/animated-art";
import type { ArtName } from "@/lib/blueprint-assets";

function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

// Home is prerendered at build time, so the hour can't come from the server:
// it would bake in the build machine's clock (UTC on CI and Vercel) and then
// disagree with the phone, and React would throw the server HTML away on that
// hydration error, taking the theme set before paint with it. The server
// snapshot is a neutral "Hello"; the phone's own hour takes over on hydration.
const noSubscribe = () => () => {};
function useGreeting() {
  return useSyncExternalStore(noSubscribe, () => greeting(), () => "Hello");
}

// Still the four of D49 - Add, Receive, Send, More, with Cash out inside More.
// Only the container changed: a white card carrying the Blueprint illustration
// instead of a tinted orb with a line glyph.
const ACTIONS: Array<{ href: string; label: string; art: ArtName }> = [
  { href: "/add", label: "Add", art: "add-money" },
  { href: "/receive", label: "Receive", art: "receive" },
  { href: "/send", label: "Send", art: "send" },
  { href: "/more", label: "More", art: "swap" },
];

/**
 * What an empty wallet should say.
 *
 * RM 0.00 with nothing under it is the first thing a new person sees, and it
 * tells them nothing about what to do next. These are the two steps that
 * actually start the app, in the order they have to happen - you cannot pay
 * for a kopi with an empty wallet. It disappears the moment there is money,
 * so it costs a returning user nothing.
 */
function FirstSteps() {
  const steps = [
    { href: "/add", title: "Put money in", sub: "Buy USDC or receive it from a friend", icon: <ArrowDown size={18} weight="bold" aria-hidden="true" /> },
    { href: "/scan", title: "Scan a table", sub: "Order and pay from your own wallet", icon: <QrCode size={18} weight="bold" aria-hidden="true" /> },
  ];
  return (
    <section
      aria-labelledby="first-steps"
      className="mt-2.5 flex flex-col gap-1 rounded-3xl p-3"
      style={{ background: "var(--surface)", boxShadow: "var(--shadow)" }}
    >
      <h2 id="first-steps" className="px-1 pt-0.5 text-[13px] font-semibold text-sub">
        New here? Two steps.
      </h2>
      {steps.map((s) => (
        <Link key={s.href} href={s.href} className="press flex min-h-[56px] items-center gap-3 rounded-2xl px-1.5">
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-accent"
            style={{ background: "var(--accent-soft)" }}
          >
            {s.icon}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold tracking-tight">{s.title}</span>
            <span className="block truncate text-[12.5px] text-sub">{s.sub}</span>
          </span>
          <CaretRight size={14} weight="bold" className="shrink-0 text-sub" aria-hidden="true" />
        </Link>
      ))}
    </section>
  );
}

function BalanceCard({ address }: { address: string }) {
  const [unit, setUnit] = useState<"MYR" | "USD">("MYR");
  const [hidden, setHidden] = useState(false);
  const { data, error, loading } = useBalances(address);
  const totalSen = data ? BigInt(data.totalSen) : null;
  const rate = data?.myrPerUsdc ? BigInt(data.myrPerUsdc) : null;
  // US cents = sen / rate (rate is MYR per USD, 1e8 fixed point).
  const usdCents = totalSen !== null && rate ? (totalSen * RATE_SCALE) / rate : null;
  const spotlight = useSpotlight();

  return (
    <>
      {/* The painted balance card. It carries its own text tokens (globals
          .balance-hero), so Amount, the unit switch and the links below all
          read white without knowing they sit on a gradient. */}
      <section aria-label="Total balance" className="balance-hero" {...spotlight}>
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-0.5 text-[14px] font-medium text-sub">
            Total balance
            <button
              type="button"
              onClick={() => setHidden((h) => !h)}
              aria-label={hidden ? "Show balance" : "Hide balance"}
              aria-pressed={hidden}
              className="press -my-2 grid h-11 w-11 place-items-center rounded-full text-sub"
            >
              {hidden ? <EyeSlash size={18} /> : <Eye size={18} />}
            </button>
          </p>
          <div role="radiogroup" aria-label="Show in" className="relative flex rounded-full p-1" style={{ background: "var(--well-strong)" }}>
            {(["MYR", "USD"] as const).map((u) => (
              <button
                key={u}
                role="radio"
                aria-checked={unit === u}
                onClick={() => setUnit(u)}
                className={cn("relative min-h-11 rounded-full px-3.5 text-[13px] font-bold", unit === u ? "text-ink" : "text-sub")}
              >
                {unit === u ? (
                  <motion.span
                    layoutId="unit-pill"
                    className="absolute inset-0 rounded-full"
                    style={{ background: "var(--surface)", boxShadow: "0 1px 3px rgba(16,24,40,.12)" }}
                    transition={SHEET_SPRING}
                  />
                ) : null}
                <span className="relative">{u}</span>
              </button>
            ))}
          </div>
        </div>
        <Link href="/assets" aria-label="See your assets" className="press mt-1 block min-h-[56px] rounded-2xl">
          {hidden ? (
            <p className="amount text-[52px] leading-[1.05]" aria-label="Balance hidden">
              ••••••
            </p>
          ) : loading && totalSen === null ? (
            <div className="h-[52px] w-56 animate-pulse rounded-2xl" style={{ background: "var(--well-strong)" }} />
          ) : error && totalSen === null ? (
            <p className="text-[15px] text-red">Couldn&apos;t load your balance. {error}</p>
          ) : unit === "MYR" && totalSen !== null ? (
            <Amount sen={totalSen} countUp className="text-[52px] leading-[1.05]" />
          ) : usdCents !== null ? (
            <Amount sen={usdCents} currency="US$" countUp className="text-[52px] leading-[1.05]" />
          ) : (
            <p className="text-[15px] text-sub">US$ view needs a CoinGecko rate.</p>
          )}
        </Link>
        <p className="mt-1 text-[13px] text-sub">
          {hidden ? "Balance hidden · " : null}
          {!hidden && unit === "MYR" && usdCents !== null ? `≈ US$${formatUnits(usdCents, 2)} · ` : null}
          {!hidden && unit === "USD" && totalSen !== null ? `≈ ${formatRinggit(totalSen)} · ` : null}
          rates by CoinGecko{data?.priceStale ? " (last good price)" : ""}
        </p>
        <div className="mt-3 flex items-center justify-between border-t border-line pt-1">
          <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-sub">
            <ShieldCheck size={16} weight="fill" className="shrink-0 text-green" aria-hidden="true" />
            Your keys · Splashz never holds your money
          </span>
          <Link href="/assets" className="press -my-1 flex min-h-11 shrink-0 items-center gap-0.5 text-[13px] font-semibold text-accent">
            Assets
            <CaretRight size={13} weight="bold" aria-hidden="true" />
          </Link>
        </div>
      </section>
      {totalSen === 0n ? <FirstSteps /> : null}
      <BackupPromptSheet balanceSen={totalSen} />
    </>
  );
}

/**
 * The balance card's light. A soft glow follows the pointer and the swirl
 * drifts the other way, which is what makes the card feel like a surface you
 * are touching rather than a picture. It writes CSS variables instead of
 * React state: a re-render per pointer move would be the most expensive thing
 * on the screen, and nothing else needs to know where the finger is.
 */
function useSpotlight() {
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
    el.style.setProperty("--lit", "1");
    el.style.setProperty("--swirl-x", `${((0.5 - x) * 14).toFixed(1)}px`);
    el.style.setProperty("--swirl-y", `${((0.5 - y) * 10).toFixed(1)}px`);
  };
  const leave = (e: React.PointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    el.style.setProperty("--lit", "0");
    el.style.setProperty("--swirl-x", "0px");
    el.style.setProperty("--swirl-y", "0px");
  };
  return { onPointerMove: move, onPointerLeave: leave, onPointerCancel: leave };
}

function SignedOutCard({ configured, onLogin }: { configured: boolean; onLogin: () => void }) {
  // The same card a signed-in wallet gets, so the first thing you see and
  // the thing you end up with are one object. It used to be the dark stage
  // panel with a ruled grid and the Z; the grid read as graph paper behind the
  // money, and the mark is the swirl now (.balance-hero paints it).
  const spotlight = useSpotlight();
  return (
    <section className="balance-hero" {...spotlight}>
      <p className="relative text-[15px] text-sub">Wallet balance</p>
      <p className="relative mt-3 max-w-[78%] text-[26px] font-semibold leading-tight tracking-tight">
        Pay cafés in stablecoins.
      </p>
      <p className="relative mt-1.5 text-[14px] text-sub">
        Splashz never holds your money. It stays in your own wallet.
      </p>
      {configured ? (
        <PillButton className="relative mt-4" onClick={onLogin}>
          Sign in
        </PillButton>
      ) : (
        <p className="relative mt-4 rounded-2xl px-3 py-2 text-[13px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
          Sign-in is unavailable right now.
        </p>
      )}
    </section>
  );
}

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit" });

function Activity({ address }: { address: string }) {
  const { data, error, reload } = useJson<{ items: ActivityItem[] }>(`/api/activity?owner=${address}`, { refreshMs: 30_000, headers: cachedProofHeaders(address) });
  const items = data?.items ?? [];
  return (
    <GlassCard className="px-[14px] py-1">
      {error && !data ? (
        <div className="flex items-center gap-2 py-2">
          <p role="alert" className="min-w-0 flex-1 text-[14px] text-sub">
            Couldn&apos;t load activity. {error}
          </p>
          <button type="button" onClick={reload} className="press btn-secondary min-h-11 shrink-0 rounded-full px-4 text-[14px] font-semibold">
            Try again
          </button>
        </div>
      ) : !data ? (
        <div aria-label="Loading activity" className="flex flex-col gap-2 py-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-11 animate-pulse rounded-2xl" style={{ background: "var(--chip-neutral-bg)" }} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-5 text-center">
          {/* Decorative: the paragraph carries the meaning. `once` would play
              on touch or focus, but the scan render that shipped on 12 Dec is
              a still with no GIF beside it, so nothing was fetched and nothing
              moved - you could press the QR and it sat there. It breathes on
              its own now and answers a press, in CSS, which costs no download
              and stops under prefers-reduced-motion. Left as AnimatedArt so
              the GIF takes over by itself if one is ever added to the set. */}
          <span className="art-press">
            <AnimatedArt name="scan" width={128} motion="once" className="art-live" />
          </span>
          <p className="py-4 text-[14px] text-sub">No payments yet. Scan a café&apos;s table QR to order.</p>
        </div>
      ) : (
        <ul>
          {items.slice(0, 5).map((it, i) => {
            // `group` so the row's own hover and press drive the icon tile
            // beside it (.icon-live): the tile is not the target, the row is.
            const row = cn("group flex items-center gap-3 py-[11px]", i > 0 && "border-t border-line");
            if (it.kind === "order") {
              const o = it.order;
              return (
                <li key={o.id} className={row}>
                  <Orb tone="gold" size="row" className="icon-live">
                    <Coffee size={20} weight="fill" />
                  </Orb>
                  {/* The shop's page, to order again; the amount opens the receipt. */}
                  <Link href={`/shops/${o.shop.slug}`} aria-label={`Order again at ${o.shop.name}`} className="press flex min-h-11 min-w-0 flex-1 flex-col justify-center">
                    <span className="block truncate text-[16px] font-semibold">{o.shop.name}</span>
                    <span className="block truncate text-[13px] text-sub">
                      {o.shop.isDemo ? "Demo shop by Move Labs" : "Splashz Menus"} · {time(it.at)}
                    </span>
                  </Link>
                  <Link
                    href={`/receipt/${o.id}`}
                    aria-label={`Receipt, ${formatRinggit(o.totalSen)}`}
                    className="press -my-1 flex min-h-11 items-center tabular text-[16px] font-semibold"
                  >
                    −{formatRinggit(o.totalSen, { bare: true })}
                  </Link>
                </li>
              );
            }
            if (it.kind === "deposit") {
              const checking = it.state === "checking" || it.state === "still-checking";
              const amount = it.sen !== null ? formatRinggit(BigInt(it.sen), { bare: true }) : `${formatUnits(BigInt(it.amountBase), it.decimals, 2)} ${it.symbol}`;
              return (
                <li key={it.id} className={row}>
                  <Orb tone={it.state === "rejected" ? "red" : checking ? "gold" : "green"} size="row" className="icon-live">
                    <ArrowDown size={20} weight="bold" />
                  </Orb>
                  <Link href="/add" className="min-w-0 flex-1">
                    <p className="truncate text-[16px] font-semibold">{depositTitle(it)}</p>
                    <p className="text-[13px] text-sub">
                      Added · {it.symbol} · {time(it.at)}
                    </p>
                  </Link>
                  <span className="flex flex-col items-end gap-0.5">
                    <span className={cn("tabular text-[16px] font-semibold", it.state === "ready" && "text-green")}>+{amount}</span>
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
                <Orb tone={it.kind === "cashout" ? "violet" : incoming ? "green" : "blue"} size="row" className="icon-live">
                  {it.kind === "cashout" ? <Bank size={20} weight="fill" /> : <PaperPlaneTilt size={20} weight="fill" style={incoming ? { transform: "scaleX(-1)" } : undefined} />}
                </Orb>
                {it.kind !== "cashout" && isTransferId(it.id) ? (
                  <Link href={receiptPath(it.id)} className="min-w-0 flex-1">
                    <p className="truncate text-[16px] font-semibold">{it.who}</p>
                    <p className="text-[13px] text-sub">
                      {label} · {it.symbol} · {time(it.at)}
                    </p>
                  </Link>
                ) : (
                  <a href={it.txSig ? solscanTx(it.txSig) : undefined} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
                    <p className="truncate text-[16px] font-semibold">{it.who}</p>
                    <p className="text-[13px] text-sub">
                      {label} · {it.symbol} · {time(it.at)}
                    </p>
                  </a>
                )}
                <span className={cn("tabular text-[16px] font-semibold", incoming && "text-green")}>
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

/** The real number of shops taking Splashz (spec 5.7c: never an invented count). */
/**
 * "Shops on Splashz": the directory link with the true count and, once the
 * directory answers, up to three real shops that open their own pages. With
 * no shops it stays a single link. Nothing here is made up.
 */
function ShopsCard() {
  const { data } = useJson<ShopsResponse>("/api/shops");
  const n = typeof data?.count === "number" ? data.count : null;
  const preview = (data?.shops ?? []).slice(0, 3);
  const head = (
    <Link href="/shops" className="press flex items-center gap-3 p-4">
      <Orb tone="red" size="md">
        <Storefront size={20} weight="fill" />
      </Orb>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold">Shops on Splashz</span>
        <span className="block text-[13px] text-sub">{n === null ? "Order at the table" : `${n} ${n === 1 ? "shop" : "shops"} · order at the table`}</span>
      </span>
      <CaretRight size={18} weight="bold" className="text-sub" aria-hidden="true" />
    </Link>
  );
  if (preview.length === 0) return <div data-rise className="glass">{head}</div>;
  return (
    <section data-rise aria-label="Shops on Splashz" className="glass">
      {head}
      <ul aria-label="Shops to try" className="px-4 pb-1">
        {preview.map((shop) => (
          <li key={shop.slug} className="border-t border-line">
            <Link href={`/shops/${shop.slug}`} className="press flex min-h-14 items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{shop.name}</span>
                <span className="block truncate text-[13px] text-sub">{shop.isDemo ? `Demo shop by Move Labs · ${shopSubtitle(shop)}` : shopSubtitle(shop)}</span>
              </span>
              <CaretRight size={16} weight="bold" className="shrink-0 text-faint" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One Home widget, by id (components/home/widgets: which ones, in what order). */
function Widget({ id, address }: { id: WidgetId; address: string | null }) {
  switch (id) {
    case "zeke":
      return (
        <div
          data-rise
          className="flex items-center gap-1.5 p-[7px]"
          style={{ borderRadius: 24, background: "var(--zeke-bar)", boxShadow: "var(--shadow)" }}
        >
          <Link href="/zeke" className="press flex min-h-11 min-w-0 flex-1 items-center gap-2.5 pl-1">
            <ZekeFace size="sm" />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                <span className="text-[16px] font-bold tracking-[-0.02em]">Ask Zeke</span>
                <span className="rounded-md px-1.5 py-px text-[10px] font-extrabold tracking-[0.08em]" style={{ background: "var(--chip-violet-bg)", color: "var(--violet-text)" }}>
                  AI
                </span>
              </span>
              <span className="block truncate text-[13px] text-sub">Make sense of your money.</span>
            </span>
          </Link>
          <Link href="/zeke?mode=speak" aria-label="Speak to Zeke" className="btn-secondary press grid h-11 w-11 shrink-0 place-items-center rounded-full">
            <Microphone size={20} />
          </Link>
          <Link href="/zeke?mode=upload" aria-label="Upload a photo or file to Zeke" className="btn-primary press grid h-11 w-11 shrink-0 place-items-center rounded-full">
            <Paperclip size={20} />
          </Link>
        </div>
      );
    case "discover":
      return <DiscoverWidget />;
    case "activity":
      return address ? (
        <section data-rise aria-labelledby="recent-activity" className="flex flex-col gap-2.5">
          {/* The widget shows the newest few; /history is all of them. */}
          <SectionHead id="recent-activity" title="Recent activity" href="/history" cta="All activity" />
          <Activity address={address} />
        </section>
      ) : null;
    case "shops":
      return <ShopsCard />;
    case "earn":
      return <EarnWidget />;
    case "coins":
      return <CoinsWidget />;
  }
}

export function HomeScreen() {
  const greet = useGreeting();
  const wallet = useSplashWallet();
  const signedIn = wallet.authenticated && wallet.address;
  // displayName comes from /api/me once the Me screen adds it; read it defensively.
  const me = useJson<{ handle?: string | null; displayName?: string | null }>(signedIn ? `/api/me?wallet=${wallet.address}` : null);
  const name = signedIn ? greetName(me.data, wallet.address!) : "Welcome";
  const prefs = useWidgetPrefs();
  const [editing, setEditing] = useState(false);

  return (
    <>
    <WelcomeGate />
    <RiseIn className="flex flex-col gap-4">
      {/* The hero: header, balance and actions. Midnight paints it (--hero-bg). */}
      <div className="hero">
        <header data-rise className="flex min-h-[52px] items-center gap-2">
          <Link href="/me" aria-label="Me and settings" className="press flex min-h-11 min-w-0 flex-1 items-center gap-2.5">
            {/* Zeke is the default face: nobody has a photo yet, and two
                letters cut from a wallet address were never a portrait. */}
            <span
              className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full"
              style={{ background: "var(--accent-soft)" }}
              aria-hidden="true"
            >
              <ZekeFace size="sm" />
            </span>
            <span className="min-w-0">
              {name ? (
                <>
                  <span className="block truncate text-[12.5px] text-sub">{greet}</span>
                  <span className="block truncate text-[16px] font-semibold tracking-tight">{name}</span>
                </>
              ) : (
                <span className="block truncate text-[16px] font-semibold tracking-tight">{greet}</span>
              )}
            </span>
          </Link>
          <NetworkChip />
          {/* The standing pair, same place as every tab header (15 Dec). */}
          <ActivityButton />
          <ZekeButton />
        </header>

        <div data-rise>
          {signedIn ? <BalanceCard address={wallet.address!} /> : <SignedOutCard configured={wallet.configured} onLogin={wallet.login} />}
        </div>

      </div>

      <section data-rise aria-labelledby="move-money" className="flex flex-col gap-2.5">
        <SectionHead id="move-money" title="Move money" href="/more" cta="All actions" />
        <nav aria-label="Money actions" className="grid grid-cols-4 gap-2">
          {ACTIONS.map((action, i) => (
            <ActionTile key={action.href} i={i} {...action} />
          ))}
        </nav>
      </section>

      {prefs
        .filter((p) => p.on && (!WIDGETS[p.id].signedInOnly || signedIn))
        .map((p) => (
          <Widget key={p.id} id={p.id} address={signedIn ? wallet.address! : null} />
        ))}

      <button
        type="button"
        data-rise
        onClick={() => setEditing(true)}
        className="press mx-auto flex min-h-11 items-center gap-2 rounded-full px-5 text-[14px] font-semibold"
        style={{ background: "var(--surface)", boxShadow: "var(--shadow)" }}
      >
        <PencilSimple size={16} weight="bold" aria-hidden="true" />
        Edit widgets
      </button>
      <EditWidgetsSheet open={editing} onClose={() => setEditing(false)} />

      <p data-rise className="px-1 text-center text-[12px] text-sub">
        Price data by CoinGecko · Splashz never holds your money
      </p>
    </RiseIn>
    </>
  );
}
