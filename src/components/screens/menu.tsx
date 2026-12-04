"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Minus, Plus, Scan, SealCheck, Storefront } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { RiseIn } from "@/components/glass/rise";
import { PillButton } from "@/components/glass/pill-button";
import { Amount } from "@/components/glass/amount";
import { DemoShopBanner } from "@/components/shell/judge-chip";
import { MenuIcon } from "@/components/shop/menu-icon";
import { ApproveSheet } from "@/components/pay/approve-sheet";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { postJson } from "@/lib/client/hooks";
import { base64ToBytes, waitForPaid } from "@/lib/client/pay";
import { formatRate, formatRinggit, formatUnits } from "@/lib/money";
import { EASE } from "@/lib/motion";
import { publicConfig } from "@/lib/config";
import { cn } from "@/lib/cn";
import type { CreatedCheckout } from "@/server/orders";

interface Item {
  id: string;
  name: string;
  description: string;
  priceMyrSen: number;
  icon: string;
}

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

export function MenuScreen({
  shop,
  table,
  menu,
}: {
  shop: { slug: string; name: string; city: string; isDemo: boolean; live: boolean };
  table: string;
  menu: Item[];
}) {
  const router = useRouter();
  const wallet = useSplashWallet();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [checkout, setCheckout] = useState<CreatedCheckout | null>(null);
  const [open, setOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  const totalSen = useMemo(() => menu.reduce((t, m) => t + (cart[m.id] ?? 0) * m.priceMyrSen, 0), [menu, cart]);

  const change = (id: string, d: number) =>
    setCart((c) => {
      const n = Math.max(0, Math.min(20, (c[id] ?? 0) + d));
      const next = { ...c, [id]: n };
      if (n === 0) delete next[id];
      return next;
    });

  async function prepare() {
    setError(null);
    if (!wallet.configured) {
      setError("Sign-in isn't set up on this server yet.");
      return;
    }
    if (!wallet.authenticated || !wallet.address) {
      wallet.login();
      return;
    }
    setPreparing(true);
    try {
      const c = await postJson<CreatedCheckout>("/api/orders", {
        shop: shop.slug,
        table,
        payer: wallet.address,
        items: Object.entries(cart).map(([id, qty]) => ({ id, qty })),
      });
      setCheckout(c);
      setOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start the payment.");
    } finally {
      setPreparing(false);
    }
  }

  async function confirm() {
    if (!checkout?.transaction) return;
    setPaying(true);
    setError(null);
    setStatus("Waiting for your approval…");
    try {
      const signature = await wallet.signAndSend(base64ToBytes(checkout.transaction.wire));
      setStatus("Sent. Checking on Solana…");
      const result = await waitForPaid(checkout.orderId, signature);
      if (result.status === "rejected") {
        setError(result.message ?? "That payment didn't match the order.");
        setPaying(false);
        return;
      }
      router.push(`/receipt/${checkout.orderId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The payment didn't go through. No money moved.");
      setPaying(false);
      setStatus(null);
    }
  }

  const q = checkout?.quote;
  const rate = q ? formatRate(BigInt(q.myrPerUsdc)) : null;
  const payBase = checkout?.route?.payInBase ?? q?.pay.estimateBase;
  const payText = q && payBase ? `${formatUnits(BigInt(payBase), q.pay.token.decimals, 2)} ${q.pay.token.symbol}` : "";
  const getText = q ? `${formatUnits(BigInt(q.settle.amountBase), q.settle.token.decimals, 2)} ${q.settle.token.symbol}` : "";

  return (
    <main className="min-h-dvh px-4 pb-36 pt-[calc(14px+env(safe-area-inset-top))]">
      <RiseIn className="flex flex-col gap-4">
        <header data-rise className="flex items-center justify-between">
          <Link href="/" aria-label="Back" className="glass press grid h-12 w-12 place-items-center rounded-full" style={{ borderRadius: 999 }}>
            <ArrowLeft size={22} />
          </Link>
          <span className="glass rounded-full px-4 py-2 text-[14px] font-bold" style={{ borderRadius: 999 }}>
            Table {table}
          </span>
        </header>

        {shop.isDemo ? (
          <div data-rise>
            <DemoShopBanner />
          </div>
        ) : null}

        <GlassCard strong className="flex items-center gap-4 p-5">
          <Orb tone="gold" size="xl">
            <Storefront size={40} weight="fill" />
          </Orb>
          <div className="min-w-0">
            <h1 className="text-[26px] font-bold leading-tight tracking-tight">{shop.name}</h1>
            <p className="mt-1 text-[14px] text-sub">
              {shop.city ? `${shop.city} · ` : ""}
              {publicConfig.cluster === "mainnet-beta" ? "pay in USDC, the café gets MYRC" : "pay in devnet USDC"}
            </p>
          </div>
        </GlassCard>

        {!shop.live ? (
          <p data-rise className="rounded-2xl px-4 py-3 text-[14px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
            This shop isn&apos;t taking payments yet. You can still look at the menu.
          </p>
        ) : null}

        <GlassCard className="px-4 py-1">
          <ul>
            {menu.map((m, i) => {
              const qty = cart[m.id] ?? 0;
              return (
                <li key={m.id} className={cn("flex items-center gap-3 py-3.5", i > 0 && "border-t border-line")}>
                  <Orb tone="gold" size="md">
                    <MenuIcon name={m.icon} size={20} />
                  </Orb>
                  <div className="min-w-0 flex-1">
                    <p className="text-[17px] font-semibold">{m.name}</p>
                    <p className="text-[13px] text-sub">
                      {m.description} · {formatRinggit(m.priceMyrSen)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <AnimatePresence initial={false}>
                      {qty > 0 ? (
                        <motion.div
                          key="minus"
                          className="flex items-center gap-1.5"
                          initial={{ opacity: 0, x: 12 }}
                          animate={{ opacity: 1, x: 0, transition: { duration: 0.24, ease: EASE.enter } }}
                          exit={{ opacity: 0, x: 12, transition: { duration: 0.16, ease: EASE.exit } }}
                        >
                          <button
                            type="button"
                            aria-label={`One less ${m.name}`}
                            onClick={() => change(m.id, -1)}
                            className="btn-secondary press grid h-11 w-11 place-items-center rounded-full"
                          >
                            <Minus size={18} weight="bold" />
                          </button>
                          <motion.span
                            key={qty}
                            initial={{ y: -6, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            className="tabular w-5 text-center text-[17px] font-bold"
                            aria-live="polite"
                          >
                            {qty}
                          </motion.span>
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                    <button
                      type="button"
                      aria-label={`Add ${m.name}`}
                      onClick={() => change(m.id, 1)}
                      className="btn-primary press grid h-11 w-11 place-items-center rounded-full"
                    >
                      <Plus size={18} weight="bold" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </GlassCard>
        {error && !open ? (
          <p role="alert" className="px-1 text-[14px] font-semibold text-red">
            {error}
          </p>
        ) : null}
      </RiseIn>

      <AnimatePresence>
        {count > 0 ? (
          <motion.div
            className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[440px] px-4 pb-[calc(12px+env(safe-area-inset-bottom))]"
            initial={{ y: 120 }}
            animate={{ y: 0, transition: { type: "spring", stiffness: 380, damping: 40 } }}
            exit={{ y: 120, transition: { duration: 0.2, ease: EASE.exit } }}
          >
            <div className="glass flex items-center gap-3 rounded-full py-2.5 pl-5 pr-2.5" style={{ borderRadius: 999 }}>
              <div className="flex-1">
                <p className="text-[13px] text-sub">
                  {count} item{count === 1 ? "" : "s"}
                </p>
                <Amount sen={totalSen} className="text-[22px] !font-semibold" />
              </div>
              <PillButton onClick={prepare} disabled={!shop.live || preparing} className="min-h-14 px-6 text-[17px]">
                <Scan size={20} weight="bold" style={{ color: "var(--gold-text)" }} />
                {preparing ? "Getting a quote…" : "Pay with Splash"}
              </PillButton>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {checkout && q ? (
        <ApproveSheet
          open={open}
          onClose={() => {
            setOpen(false);
            setError(null);
          }}
          title={`Pay ${shop.name}`}
          head={
            <>
              <Orb tone="gold" size="lg">
                <Storefront size={26} weight="fill" />
              </Orb>
              <div>
                <p className="flex items-center gap-1.5 text-[18px] font-bold">
                  {shop.name}
                  {!shop.isDemo ? <SealCheck size={18} weight="fill" className="text-teal" aria-label="Verified shop" /> : null}
                </p>
                <p className="text-[13px] text-sub">
                  {shop.isDemo ? "Demo shop by Move Labs" : "Verified shop"} · Table {table}
                </p>
              </div>
            </>
          }
          amountSen={q.totalSen}
          summary={
            <span>
              You pay <b className="text-ink">{payText}</b>
              {q.swap ? (
                <>
                  {" "}
                  → café gets <b className="text-ink">{getText}</b>
                </>
              ) : (
                " → straight to the café"
              )}
            </span>
          }
          rows={[
            { label: "Rate", value: `1 USDC = RM ${rate} · CoinGecko` },
            ...(q.swap ? [{ label: "Swap", value: `Jupiter · max 1% slippage` }] : []),
            { label: "Network fee", value: "Paid by Splash" },
            { label: "Splash fee", value: "RM 0.00" },
          ]}
          details={[
            { label: "From", value: wallet.address ? short(wallet.address) : "-" },
            { label: "To", value: `${shop.name} (its own wallet)` },
            ...(checkout.route
              ? [
                  { label: "Route", value: checkout.route.label },
                  {
                    label: "Most you pay",
                    value: `${formatUnits(BigInt(checkout.route.maxPayInBase), q.pay.token.decimals, 6)} ${q.pay.token.symbol}`,
                  },
                ]
              : []),
            { label: "Price", value: `CoinGecko, ${new Date(q.asOf).toLocaleTimeString("en-MY")}${q.stale ? " (last good)" : ""}` },
            { label: "Order", value: `#${String(checkout.orderSeq).padStart(4, "0")} · Table ${table}` },
            { label: "Payment ID", value: checkout.memo },
            ...q.checks.map((c) => ({ label: c.label, value: `${c.ok ? "✓" : "✗"} ${c.detail}` })),
          ]}
          checks={{ ok: q.ok, text: q.ok ? "Price, peg and liquidity checked" : (q.reason ?? "A check failed") }}
          simulation={
            checkout.transaction
              ? { ran: true, ok: checkout.transaction.simulation.ok, error: checkout.transaction.simulation.error }
              : null
          }
          onConfirm={confirm}
          busy={paying}
          status={status}
          error={error}
        />
      ) : null}
    </main>
  );
}
