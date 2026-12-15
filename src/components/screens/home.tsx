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
  Plus,
  SquaresFour,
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
import { SectionHead } from "@/components/prism/tiles";
import { NetworkChip } from "@/components/shell/judge-chip";
import { ActivityButton } from "@/components/shell/activity-button";
import { ZekeButton } from "@/components/shell/zeke-button";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { BackupPromptSheet } from "@/components/security/backup-prompt";
import { WelcomeGate } from "@/components/onboarding/welcome-gate";
import { TokenBadge } from "@/components/screens/assets";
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

/**
 * What an empty wallet should say.
 *
 * RM 0.00 with nothing under it is the first thing a new person sees, and it
 * tells them nothing about what to do next. These are the two steps that
 * actually start the app, in the order they have to happen - you cannot pay
 * for a kopi with an empty wallet. It disappears the moment there is money,
 * so it costs a returning user nothing.
 */
/** Home's four actions. Cash out lives inside More (D49). */
const HOME_ACTIONS = [
  { href: "/add", label: "Add", Icon: Plus },
  { href: "/send", label: "Send", Icon: PaperPlaneTilt },
  { href: "/receive", label: "Receive", Icon: ArrowDown },
  { href: "/more", label: "More", Icon: SquaresFour },
] as const;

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

/**
 * The balance, on bare paper.
 *
 * Every other thing on Home sits inside a tinted block. This one does not,
 * and that is the point: the blocks are Splashz's interface, and the money
 * is not inside any of them. It is the non-custodial promise said in layout
 * instead of fine print. Wallets normally do the reverse and put the balance
 * in the glossiest card on the screen, which quietly says the opposite.
 *
 * Don't give this a background.
 */
function OpenBalance({ address }: { address: string }) {
  const [unit, setUnit] = useState<"MYR" | "USD">("MYR");
  const [hidden, setHidden] = useState(false);
  const { data, error, loading } = useBalances(address);
  const totalSen = data ? BigInt(data.totalSen) : null;
  const rate = data?.myrPerUsdc ? BigInt(data.myrPerUsdc) : null;
  // US cents = sen / rate (rate is MYR per USD, 1e8 fixed point).
  const usdCents = totalSen !== null && rate ? (totalSen * RATE_SCALE) / rate : null;

  return (
    <>
      <section aria-label="Total balance" className="px-1 pt-1">
        <div className="flex items-center gap-1">
          <p className="text-[12.5px] font-medium text-sub">Total balance</p>
          <button
            type="button"
            onClick={() => setHidden((h) => !h)}
            aria-label={hidden ? "Show balance" : "Hide balance"}
            aria-pressed={hidden}
            /* 44 square, not 36 wide: a target this small is the one on this
               screen a thumb reaches for without looking. */
            className="press -my-2 grid size-11 place-items-center rounded-full text-sub"
          >
            {hidden ? <EyeSlash size={16} /> : <Eye size={16} />}
          </button>
          <span className="flex-1" />
          <div role="radiogroup" aria-label="Show in" className="relative flex rounded-full p-0.5" style={{ background: "var(--surface)" }}>
            {(["MYR", "USD"] as const).map((u) => (
              <button
                key={u}
                role="radio"
                aria-checked={unit === u}
                onClick={() => setUnit(u)}
                /* min-h-11 so the switch clears 44 px; the pill grows with it. */
                className={cn("relative min-h-11 min-w-11 rounded-full px-3 text-[12.5px] font-semibold", unit === u ? "text-ink" : "text-sub")}
              >
                {unit === u ? (
                  <motion.span
                    layoutId="unit-pill"
                    className="absolute inset-0 rounded-full"
                    style={{ background: "var(--surface-2)", boxShadow: "0 1px 3px rgba(16,24,40,.10)" }}
                    transition={SHEET_SPRING}
                  />
                ) : null}
                <span className="relative">{u}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-1.5 min-h-[52px]">
          {hidden ? (
            <p className="amount balance text-[46px]" aria-label="Balance hidden">
              ••••••
            </p>
          ) : loading && totalSen === null ? (
            <div className="h-[46px] w-52 animate-pulse rounded-2xl" style={{ background: "var(--surface)" }} />
          ) : error && totalSen === null ? (
            <p className="text-[15px] text-red">Couldn&apos;t load your balance. {error}</p>
          ) : unit === "MYR" && totalSen !== null ? (
            <Amount sen={totalSen} countUp className="balance text-[46px]" />
          ) : usdCents !== null ? (
            <Amount sen={usdCents} currency="US$" countUp className="balance text-[46px]" />
          ) : (
            <p className="text-[15px] text-sub">US$ view needs a CoinGecko rate.</p>
          )}
        </div>

        <p className="mt-2 flex items-center gap-1.5 text-[12.5px] text-sub">
          <ShieldCheck size={15} weight="fill" className="shrink-0 text-green" aria-hidden="true" />
          In your own wallet · Splashz never holds your money
        </p>
        {!hidden && unit === "MYR" && usdCents !== null ? (
          <p className="mt-0.5 text-[12.5px] text-sub">
            ≈ US${formatUnits(usdCents, 2)} · rates by CoinGecko{data?.priceStale ? " (last good price)" : ""}
          </p>
        ) : null}
      </section>
      {totalSen === 0n ? <FirstSteps /> : null}
      <BackupPromptSheet balanceSen={totalSen} />
    </>
  );
}

/**
 * The four things people come to do, in one block.
 *
 * Deliberately still. The tiles these replaced floated on an infinite loop,
 * which on a screen someone opens twenty times a day reads as restlessness
 * rather than life, and perpetual motion is the surest sign of a design that
 * is decorating instead of saying something. Press feedback only.
 */
function HomeActions() {
  return (
    <nav aria-label="Money actions" className="glass grid grid-cols-4 gap-1.5 p-2.5">
      {HOME_ACTIONS.map(({ href, label, Icon }) => (
        <Link
          key={href}
          href={href}
          className="press grid min-h-[76px] place-items-center gap-1.5 rounded-2xl py-3"
          style={{ background: "var(--surface-2)" }}
        >
          <Icon size={21} weight="bold" className="text-accent" aria-hidden="true" />
          <span className="text-[12px] font-semibold">{label}</span>
        </Link>
      ))}
    </nav>
  );
}

/**
 * What the wallet actually holds.
 *
 * Home had no token list at all: to see a coin you had to know to open
 * Assets. For someone whose first wallet this is, "where is my money" is the
 * question the first screen has to answer, so it answers it here.
 *
 * No invented price moves. The balances endpoint gives what each holding is
 * worth in ringgit and nothing about how it moved, so the row says the two
 * things that are true: what you hold, and what it is worth today.
 */
function TokenList({ address }: { address: string }) {
  const { data } = useBalances(address);
  const held = (data?.tokens ?? []).filter((t) => BigInt(t.base) > 0n);
  if (!data) return null;

  return (
    <section aria-labelledby="your-tokens" className="glass p-1.5">
      <div className="flex items-center justify-between px-3 pb-1 pt-2.5">
        <h2 id="your-tokens" className="text-[11px] font-semibold uppercase tracking-[0.09em] text-sub">
          Your tokens
        </h2>
        {/* 44 square: it is laid out as a flex row, so the inline-link
            exception to the touch-target rule does not cover it. */}
        <Link
          href="/assets"
          /* "All" is enough beside the heading it sits on, but on its own -
             which is how a screen reader reads a link - it says nothing about
             what of. The visible word stays; the name spells it out. */
          aria-label="See your assets"
          className="press -my-1 -mr-2 flex min-h-11 min-w-11 items-center justify-end gap-0.5 pr-2 text-[12.5px] font-semibold text-accent"
        >
          All
          <CaretRight size={12} weight="bold" aria-hidden="true" />
        </Link>
      </div>

      {held.length === 0 ? (
        <p className="px-3 pb-3 pt-1 text-[13px] text-sub">Nothing yet. Add money and it shows up here.</p>
      ) : (
        <ul>
          {held.map((t) => {
            return (
              <li key={t.mint}>
                <Link href="/assets" className="press flex items-center gap-3 rounded-2xl px-3 py-2.5">
                  <TokenBadge symbol={t.symbol} />
                  {/* The badge already says the ticker, so the left column
                      says what the thing is and the right says what you have
                      and what it is worth. Saying "USDC" three times in one
                      row told a first-time holder nothing three times. */}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-semibold">{t.symbol}</span>
                    <span className="block truncate text-[12px] text-sub">{t.name}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    {t.sen !== null ? (
                      <Amount sen={BigInt(t.sen)} name={t.symbol} className="block text-[15px] font-semibold" />
                    ) : (
                      <span className="block text-[12.5px] text-sub">No price yet</span>
                    )}
                    {/* Two decimals, like Assets. The raw base unit rendered
                        20 USDC as "20.000000", which is a ledger talking. */}
                    <span className="mt-0.5 block tabular text-[12px] text-sub">
                      {formatUnits(BigInt(t.base), t.decimals, 2)} {t.symbol}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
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
          {signedIn ? <OpenBalance address={wallet.address!} /> : <SignedOutCard configured={wallet.configured} onLogin={wallet.login} />}
        </div>
      </div>

      {/* Actions, then what you hold. Home used to open on a section head and
          a row of floating tiles, then send you to Assets to find out what
          was actually in the wallet. For a first wallet that is the wrong
          order: do something, or see what you have. Both are here now. */}
      <div data-rise>
        <HomeActions />
      </div>

      {signedIn ? (
        <div data-rise>
          <TokenList address={wallet.address!} />
        </div>
      ) : null}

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
