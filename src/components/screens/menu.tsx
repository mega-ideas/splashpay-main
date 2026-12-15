"use client";

import { networkFeeLabel } from "@/lib/fees";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Minus, Plus, Scan, SealCheck, Storefront } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { RiseIn } from "@/components/glass/rise";
import { PillButton } from "@/components/glass/pill-button";
import { Amount } from "@/components/glass/amount";
import { DemoShopBanner } from "@/components/shell/judge-chip";
import { MenuIcon } from "@/components/shop/menu-icon";
import { ApproveSheet } from "@/components/pay/approve-sheet";
import { PayReviewScreen, defaultPick, optionKey, optionStates } from "@/components/pay/pay-review";
import { PayQrSheet } from "@/components/pay/pay-qr-sheet";
import { SplitSheet } from "@/components/pay/split-sheet";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { proofJson, releaseHoldQuietly, useWalletProof } from "@/lib/client/wallet-proof";
import { arrivedAt, EXPIRED_BLOCKHASH_MESSAGE, isExpiredBlockhash } from "@/lib/client/tx-errors";
import { postJson, useBalances } from "@/lib/client/hooks";
import { base64ToBytes, waitForPaid } from "@/lib/client/pay";
import { formatRinggit, formatUnits } from "@/lib/money";
import { formatUnitsCeil, rateLine, tableLabel } from "@/lib/orders/pay";
import { EASE } from "@/lib/motion";
import { publicConfig } from "@/lib/config";
import { cn } from "@/lib/cn";
import type { CreatedCheckout, CreatedSplit, PayReview } from "@/server/orders";

interface Item {
  id: string;
  name: string;
  description: string;
  priceMyrSen: number;
  icon: string;
  /** Menu section ("Drinks"); empty = none. */
  category: string;
}

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** Non-empty categories in menu order. Tabs show only when there are two or more. */
export function menuCategories(menu: ReadonlyArray<{ category: string }>): string[] {
  const out: string[] = [];
  for (const m of menu) {
    const c = m.category.trim();
    if (c && !out.includes(c)) out.push(c);
  }
  return out;
}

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
  const getProof = useWalletProof();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [tab, setTab] = useState<string>("All");
  const [review, setReview] = useState<PayReview | null>(null);
  // The chosen pay option, by mint: any token the person holds can pay now,
  // and a symbol no longer identifies one.
  const [picked, setPicked] = useState<string | null>(null);
  const [checkout, setCheckout] = useState<CreatedCheckout | null>(null);
  // When the transaction in `checkout` was built. The sheet uses it to stop
  // offering a transaction whose network window has closed.
  const [builtAt, setBuiltAt] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  /** The payment QR, when the bill is being paid by a wallet that isn't this phone. */
  const [qr, setQr] = useState(false);
  /** The split, when the bill is being shared between the table (D53). */
  const [split, setSplit] = useState<CreatedSplit | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const balances = useBalances(review ? wallet.address : null);
  const states = review ? optionStates(review, balances.data) : [];
  // Start on MYRC when it can pay; the customer can switch.
  const pick = picked && states.some((s) => optionKey(s.option) === picked && s.usable) ? picked : defaultPick(states);
  const categories = useMemo(() => menuCategories(menu), [menu]);
  const shown = tab === "All" ? menu : menu.filter((m) => m.category.trim() === tab);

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
      const r = await postJson<PayReview>("/api/orders/quote", {
        shop: shop.slug,
        table,
        payer: wallet.address,
        items: Object.entries(cart).map(([id, qty]) => ({ id, qty })),
      });
      setReview(r);
      setPicked(null);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start the payment.");
    } finally {
      setPreparing(false);
    }
  }

  /**
   * From the review: create the order and open whichever way of paying was
   * picked. `openPayer` makes it a payment QR - the order is opened to any
   * wallet and no transaction is built, because the payer isn't known until
   * someone scans.
   */
  async function startPayment(openPayer = false) {
    if (!wallet.address || !pick) return;
    setError(null);
    setPreparing(true);
    try {
      // Creating the order proves it's this wallet paying (one signature,
      // cached for the session); the server checks it before reserving.
      const proof = await getProof();
      const c = await proofJson<CreatedCheckout>("/api/orders", proof, {
        shop: shop.slug,
        table,
        payer: wallet.address,
        payWith: pick,
        openPayer,
        items: Object.entries(cart).map(([id, qty]) => ({ id, qty })),
      });
      setCheckout(c);
      setBuiltAt(arrivedAt());
      if (openPayer) setQr(true);
      else setOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start the payment.");
    } finally {
      setPreparing(false);
    }
  }

  /**
   * Split this bill into one QR per person (D53).
   *
   * Each share is created as its own open order, so nothing is built or
   * signed here: the sheet shows a code per person and each wallet pays its
   * own share straight to the café.
   */
  async function startSplit(ways: number) {
    if (!wallet.address) return;
    setError(null);
    setPreparing(true);
    try {
      const proof = await getProof();
      const s = await proofJson<CreatedSplit>("/api/split", proof, {
        shop: shop.slug,
        table,
        payer: wallet.address,
        ways,
        items: Object.entries(cart).map(([id, qty]) => ({ id, qty })),
      });
      setSplit(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't split this bill.");
    } finally {
      setPreparing(false);
    }
  }

  async function confirm() {
    if (!checkout?.transaction) return;
    setPaying(true);
    setError(null);
    setStatus("Waiting for your approval…");
    let signature: string;
    try {
      signature = await wallet.signAndSend(base64ToBytes(checkout.transaction.wire));
    } catch (e) {
      // The wallet may fail after sending, so don't promise no money moved:
      // ask the server, which reads the shop's ledger on Solana.
      const id = checkout.orderId;
      const check = (await fetch(`/api/orders/${id}/verify`, { method: "POST", body: "{}", headers: { "content-type": "application/json" } })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)) as { status?: string } | null;
      if (check?.status === "paid") {
        router.push(`/receipt/${id}`);
        return;
      }
      // An expired payment window is the one failure we can be definite
      // about: the network refused the transaction before it existed, so
      // nothing moved. Say so, and put them back on the menu, because the
      // transaction in hand is dead and only a fresh order can be paid.
      // Tapping Pay again builds a new one.
      if (isExpiredBlockhash(e)) {
        setError(EXPIRED_BLOCKHASH_MESSAGE);
        setPaying(false);
        setStatus(null);
        releaseHoldQuietly(wallet.address, id);
        setCheckout(null);
        setBuiltAt(null);
        setOpen(false);
        return;
      }
      setError(e instanceof Error ? e.message : "The payment didn't go through.");
      setPaying(false);
      setStatus(null);
      return;
    }
    setStatus("Sent. Checking on Solana…");
    const proof = await getProof().catch(() => null);
    const result = proof ? await waitForPaid(checkout.orderId, signature, proof) : null;
    if (result?.status === "rejected") {
      // This order can't be paid again: close it so the next tap starts fresh.
      setError(result.message ?? "That payment didn't match the order.");
      setPaying(false);
      setStatus(null);
      releaseHoldQuietly(wallet.address, checkout.orderId);
      setOpen(false);
      return;
    }
    // Paid, expired or still confirming: the receipt shows which, and keeps checking.
    router.push(`/receipt/${checkout.orderId}`);
  }

  const q = checkout?.quote;
  const payBase = checkout?.payAmountBase ?? checkout?.route?.payInBase ?? q?.pay.estimateBase;
  const paySym = q?.pay.token.symbol ?? "";
  const payText = q && payBase ? `${formatUnits(BigInt(payBase), q.pay.token.decimals, 2)} ${paySym}` : "";
  // What the test run proved: a swap spends at most the route's cap; a direct payment exactly the bill.
  const simNote =
    q && checkout?.route
      ? `sends at most ${formatUnitsCeil(BigInt(checkout.route.maxPayInBase), q.pay.token.decimals, 2)} ${paySym}`
      : q
        ? `sends exactly ${payText}`
        : undefined;
  const where = tableLabel(table);

  return (
    <main className="min-h-dvh px-4 pb-36 pt-[calc(14px+env(safe-area-inset-top))]">
      {review ? (
        <RiseIn key="review" className="flex flex-col gap-4">
          <PayReviewScreen
            review={review}
            balances={balances.data}
            picked={pick}
            onPick={setPicked}
            onBack={() => {
              setReview(null);
              setError(null);
            }}
            onPay={() => startPayment(false)}
            onPayWithQr={() => startPayment(true)}
            onSplit={startSplit}
            busy={preparing}
            error={!open ? error : null}
          />
        </RiseIn>
      ) : (
      <RiseIn key="menu" className="flex flex-col gap-4">
        <header data-rise className="flex items-center justify-between">
          <Link href="/scan" aria-label="Back to Scan" className="glass press grid h-12 w-12 place-items-center rounded-full" style={{ borderRadius: 999 }}>
            <ArrowLeft size={22} />
          </Link>
          <span className="glass rounded-full px-4 py-2 text-[14px] font-bold" style={{ borderRadius: 999 }}>
            {where}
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
              {(() => {
                // Devnet has no MYRC, so judge mode says what really works there.
                const how = publicConfig.cluster === "mainnet-beta" ? "pay in MYRC or USDC" : "pay in devnet USDC";
                return shop.city ? `${shop.city} · ${how}` : how.charAt(0).toUpperCase() + how.slice(1);
              })()}
            </p>
          </div>
        </GlassCard>

        {!shop.live ? (
          <p data-rise className="rounded-2xl px-4 py-3 text-[14px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
            This shop isn&apos;t taking payments yet. You can still look at the menu.
          </p>
        ) : null}

        {categories.length >= 2 ? (
          <div data-rise role="tablist" aria-label="Menu sections" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {["All", ...categories].map((c) => (
              <button
                key={c}
                type="button"
                role="tab"
                aria-selected={tab === c}
                onClick={() => setTab(c)}
                className={cn("press min-h-11 shrink-0 rounded-full px-4 text-[15px] font-semibold", tab === c ? "btn-primary" : "btn-secondary")}
              >
                {c}
              </button>
            ))}
          </div>
        ) : null}

        <GlassCard className="px-4 py-1">
          <ul>
            {shown.map((m, i) => {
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
      )}

      <AnimatePresence>
        {count > 0 && !review ? (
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
                {preparing ? "Getting a quote…" : "Pay with Splashz"}
              </PillButton>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {checkout && q ? (
        <ApproveSheet
          open={open}
          builtAt={builtAt}
          restarting={preparing}
          onRestart={() => {
            // The transaction on the table is past its network window. Give
            // the bill back to today's limit and build a new order at the
            // current price. The old checkout stays in place until the new
            // one replaces it, because clearing it here would unmount this
            // sheet and flicker it shut and open again mid-restart. Nothing
            // can be signed meanwhile: the window being closed is what put
            // this button here, and it stays closed until `builtAt` moves.
            releaseHoldQuietly(wallet.address, checkout.orderId);
            setError(null);
            void startPayment();
          }}
          onClose={() => {
            // Closed without paying: the bill goes back to today's limit (the
            // next "Pay" builds a fresh order).
            releaseHoldQuietly(wallet.address, checkout.orderId);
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
                  {shop.isDemo ? "Demo shop by Move Labs" : "Verified shop"} · {where}
                </p>
              </div>
            </>
          }
          amountSen={q.totalSen}
          summary={
            <span>
              <b className="text-ink">{payText}</b> from your wallet
            </span>
          }
          rows={[
            { label: "Pay with", value: payText },
            { label: "Shop gets", value: `${formatRinggit(q.totalSen)} as ${q.settle.token.symbol}` },
            { label: "Network fee", value: networkFeeLabel() },
          ]}
          details={[
            { label: "From", value: wallet.address ? `Your wallet · ${short(wallet.address)}` : "Your wallet" },
            {
              label: "To",
              value: (
                <span>
                  {shop.name} · {short(checkout.shopWallet.wallet)}
                  {checkout.shopWallet.ok ? (
                    <span className="ml-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: "var(--chip-green-bg)", color: "var(--green-text)" }}>
                      verified
                    </span>
                  ) : null}
                </span>
              ),
            },
            {
              label: "Swap",
              value: checkout.route ? `${paySym} to ${q.settle.token.symbol} on Jupiter · ${checkout.route.label}` : `None, paid in ${paySym}`,
            },
            ...(checkout.route
              ? [
                  {
                    label: "Most you pay",
                    value: `${formatUnits(BigInt(checkout.route.maxPayInBase), q.pay.token.decimals, 6)} ${paySym}`,
                  },
                ]
              : []),
            { label: "Rate", value: `${rateLine(paySym, BigInt(q.payRateMicro))} · CoinGecko${q.stale ? " (last good)" : ""}` },
            { label: "Splashz fee", value: "RM 0.00" },
            { label: "Order", value: `#${String(checkout.orderSeq).padStart(4, "0")} · ${where}` },
            { label: "Payment ID", value: checkout.memo },
            ...q.checks.map((c) => ({ label: c.label, value: `${c.ok ? "✓" : "✗"} ${c.detail}` })),
          ]}
          checks={{ ok: q.ok, text: q.ok ? "Price, liquidity and shop wallet checked" : (q.reason ?? "A check failed") }}
          simulation={
            checkout.transaction
              ? { ran: true, ok: checkout.transaction.simulation.ok, error: checkout.transaction.simulation.error }
              : null
          }
          simulationNote={simNote}
          onConfirm={confirm}
          busy={paying}
          status={status}
          error={error}
        />
      ) : null}

      {checkout ? (
        <PayQrSheet
          open={qr}
          onClose={() => {
            // Closed without paying: the bill goes back to today's limit. The
            // order stays open on Solana until its intent expires, so a wallet
            // that already scanned can still finish - the receipt will show it.
            releaseHoldQuietly(wallet.address, checkout.orderId);
            setQr(false);
            setError(null);
          }}
          orderId={checkout.orderId}
          shopName={shop.name}
          orderSeq={checkout.orderSeq}
          totalSen={checkout.quote.totalSen}
        />
      ) : null}

      {split ? (
        <SplitSheet
          open
          onClose={() => {
            // The shares stay open on Solana until their intents expire, so
            // anyone who already scanned can still finish; the café's board
            // shows what was paid either way.
            setSplit(null);
            setError(null);
          }}
          split={split}
          shopName={shop.name}
        />
      ) : null}
    </main>
  );
}
