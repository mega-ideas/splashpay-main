"use client";

import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Check, Plant, Receipt, LockKey } from "@/components/icons";
import { ZekeArt } from "@/components/zeke/zeke-art";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { Amount } from "@/components/glass/amount";
import { RiseIn } from "@/components/glass/rise";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { DemoShopBanner } from "@/components/shell/judge-chip";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useStored } from "@/lib/client/storage";
import { encodeProof, ownerMessage } from "@/lib/owner-auth";
import { useBalances, useJson, usePrices } from "@/lib/client/hooks";
import { formatRinggit, formatUnits, usdBaseToSen } from "@/lib/money";
import { formatMytTime, tableLabel } from "@/lib/orders/pay";
import { JUPITER_LEND_USDC, type YieldsResponse } from "@/lib/yields";
import { EASE } from "@/lib/motion";
import { publicConfig } from "@/lib/config";
import { tokenByMint } from "@/lib/solana/tokens";
import { cn } from "@/lib/cn";
import { takeNewPaid } from "@/lib/announce";
import { useAnnouncer } from "@/lib/client/announcer";
import { AnnounceCard, PaidFlash, PaymentNotice, type PaidNotice } from "@/components/shop/announce";
import type { OrderView } from "@/server/orders";

interface Snapshot {
  orders: OrderView[];
  takings: { count: number; totalSen: number; byMint: Record<string, string> };
}

const PROOF_KEY = (slug: string) => `splash-owner-proof:${slug}`;

function useFeed(
  slug: string,
  proof: string | null,
  enabled: boolean,
  onPaid: (orders: OrderView[]) => void,
  onDenied: () => void,
) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  // Every order id this screen has shown. The first load fills it quietly;
  // after that, any id it lacks is a payment that just landed.
  const seen = useRef<Set<string> | null>(null);
  const paid = useEffectEvent(onPaid);
  const denied = useEffectEvent(onDenied);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState<"stream" | "poll" | "off">("off");

  /** Apply a "served" change (from this device or the stream). */
  const markLocal = useCallback((id: string, servedAt: string) => {
    setSnap((s) => (s ? { ...s, orders: s.orders.map((o) => (o.id === id && !o.servedAt ? { ...o, servedAt } : o)) } : s));
  }, []);

  useEffect(() => {
    if (!enabled) return;
    // EventSource can't send headers, so the stream carries the proof in the
    // query string; polling sends it as a header.
    const qs = proof ? `?proof=${encodeURIComponent(proof)}` : "";
    const headers: Record<string, string> = proof ? { "x-owner-proof": proof } : {};
    let poll: number | null = null;
    let stopped = false;
    let es: EventSource | null = null;
    const notice = (orders: OrderView[]) => {
      if (!seen.current) {
        seen.current = new Set(orders.map((o) => o.id));
        return;
      }
      const fresh = takeNewPaid(seen.current, orders);
      if (fresh.length) paid(fresh);
    };

    const startPolling = () => {
      setLive("poll");
      const tick = async () => {
        try {
          const r = await fetch(`/api/shops/${slug}/feed?mode=poll`, { cache: "no-store", headers });
          const body = (await r.json().catch(() => ({}))) as Partial<Snapshot> & { error?: string };
          if (stopped) return;
          if (r.status === 401) {
            // The owner sign-in ran out (or was never valid): stop asking.
            stopped = true;
            if (poll !== null) window.clearInterval(poll);
            setError(body.error ?? "Only the shop's owner can see its orders.");
            denied();
          } else if (!r.ok || !body.orders) setError(body.error ?? "Couldn't load orders.");
          else {
            setSnap(body as Snapshot);
            setError(null);
            notice(body.orders);
          }
        } catch {
          if (!stopped) setError("Couldn't load orders.");
        }
      };
      void tick();
      poll = window.setInterval(tick, 3000);
    };

    if (typeof EventSource !== "undefined") {
      es = new EventSource(`/api/shops/${slug}/feed${qs}`);
      es.addEventListener("snapshot", (e) => {
        const next = JSON.parse((e as MessageEvent).data) as Snapshot;
        setSnap(next);
        notice(next.orders);
        setLive("stream");
        setError(null);
      });
      es.addEventListener("paid", (e) => {
        const o = JSON.parse((e as MessageEvent).data) as OrderView;
        notice([o]);
        setSnap((s) => {
          if (!s || s.orders.some((x) => x.id === o.id)) return s;
          const byMint = { ...s.takings.byMint, [o.settleMint]: (BigInt(s.takings.byMint[o.settleMint] ?? "0") + BigInt(o.settleAmountBase)).toString() };
          return { orders: [o, ...s.orders], takings: { count: s.takings.count + 1, totalSen: s.takings.totalSen + o.totalSen, byMint } };
        });
      });
      es.addEventListener("served", (e) => {
        const { id, servedAt } = JSON.parse((e as MessageEvent).data) as { id: string; servedAt: string };
        markLocal(id, servedAt);
      });
      es.onerror = () => {
        // The server closes each stream after ~55 s; EventSource reconnects.
        // If it can't (401, no SSE support on a proxy), fall back to polling.
        if (es?.readyState === EventSource.CLOSED) {
          es.close();
          if (poll === null) startPolling();
        }
      };
    } else startPolling();

    return () => {
      stopped = true;
      es?.close();
      if (poll !== null) window.clearInterval(poll);
    };
  }, [slug, proof, enabled, markLocal]);

  return { snap, error, live, markLocal };
}

export function TakingsScreen({
  shop,
  openToAll,
}: {
  shop: { slug: string; name: string; isDemo: boolean; wallet: string };
  openToAll: boolean;
}) {
  const wallet = useSplashWallet();
  const stored = useStored("session", PROOF_KEY(shop.slug));
  const [fresh, setProof] = useState<string | null>(null);
  const proof = fresh ?? stored;
  const [proving, setProving] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  const isOwner = Boolean(wallet.address && wallet.address === shop.wallet);
  const allowed = openToAll || Boolean(proof);
  const announcer = useAnnouncer(shop.slug);
  const [paidNotice, setPaidNotice] = useState<PaidNotice | null>(null);
  /** The 12-hour owner proof ran out: forget it and show "Open owner view" again. */
  const expire = useCallback(() => {
    if (!proof) return;
    sessionStorage.removeItem(PROOF_KEY(shop.slug));
    setProof(null);
    setExpired(true);
  }, [proof, shop.slug]);
  const { snap, error, live, markLocal } = useFeed(
    shop.slug,
    proof,
    allowed,
    (orders) => {
      setPaidNotice({ id: Date.now(), orders });
      announcer.play(orders.map((o) => o.totalSen));
    },
    expire,
  );
  useEffect(() => {
    if (!paidNotice) return;
    const t = window.setTimeout(() => setPaidNotice(null), 6000);
    return () => window.clearTimeout(t);
  }, [paidNotice]);
  const prices = usePrices();
  const shopBalances = useBalances(allowed ? shop.wallet : null);
  const yields = useJson<YieldsResponse>(allowed ? "/api/yields" : null);
  const [serving, setServing] = useState<string | null>(null);
  const [serveError, setServeError] = useState<string | null>(null);

  const usdc = shopBalances.data?.tokens.find((t) => t.symbol === "USDC");
  const walletUsdc = usdc ? BigInt(usdc.base) : 0n;
  const earnBps = yields.data?.vaults.find((v) => v.slug === JUPITER_LEND_USDC)?.apyBps ?? null;

  async function serve(id: string) {
    setServeError(null);
    setServing(id);
    try {
      const r = await fetch(`/api/orders/${id}/served`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(proof ? { "x-owner-proof": proof } : {}) },
        body: "{}",
      });
      const body = (await r.json().catch(() => ({}))) as { order?: OrderView; error?: string };
      if (r.status === 401 && proof) return expire();
      if (!r.ok || !body.order?.servedAt) throw new Error(body.error ?? "Couldn't mark it served.");
      markLocal(id, body.order.servedAt);
    } catch (e) {
      setServeError(e instanceof Error ? e.message : "Couldn't mark it served.");
    } finally {
      setServing(null);
    }
  }

  const prove = useCallback(async () => {
    setProofError(null);
    setProving(true);
    try {
      const issuedAt = new Date().toISOString();
      const sig = await wallet.signMessage(new TextEncoder().encode(ownerMessage(shop.slug, shop.wallet, issuedAt)));
      const p = encodeProof({ issuedAt, signature: btoa(String.fromCharCode(...sig)) });
      sessionStorage.setItem(PROOF_KEY(shop.slug), p);
      setProof(p);
      setExpired(false);
    } catch (e) {
      setProofError(e instanceof Error ? e.message : "Couldn't sign.");
    } finally {
      setProving(false);
    }
  }, [wallet, shop.slug, shop.wallet]);

  return (
    <main className="min-h-dvh px-4 pb-10 pt-[calc(14px+env(safe-area-inset-top))]">
      <RiseIn className="flex flex-col gap-4">
        <header data-rise className="flex items-center gap-3">
          <Link href="/" aria-label="Back" className="glass press grid h-12 w-12 place-items-center rounded-full" style={{ borderRadius: 999 }}>
            <ArrowLeft size={22} />
          </Link>
          <div className="flex-1">
            <h1 className="text-[22px] font-bold leading-tight">{shop.name}</h1>
            <p className="text-[13px] text-sub">
              Owner view{live === "stream" ? " · live" : live === "poll" ? " · updating every 3 s" : ""}
            </p>
          </div>
        </header>

        {shop.isDemo ? (
          <div data-rise>
            <DemoShopBanner />
          </div>
        ) : null}

        {!allowed ? (
          <GlassCard strong className="p-5">
            <Orb tone="teal" size="md">
              <LockKey size={20} weight="fill" />
            </Orb>
            <p className="mt-3 text-[18px] font-bold">Only the owner can see orders</p>
            {expired ? (
              <p role="status" className="mt-1 text-[14px] font-semibold">
                Your owner sign-in ran out. Open owner view again.
              </p>
            ) : null}
            <p className="mt-1 text-[14px] text-sub">
              Sign a short message with the wallet that receives {shop.name}&apos;s takings. It can&apos;t move money.
            </p>
            {isOwner ? (
              <PillButton className="mt-4" onClick={prove} disabled={proving}>
                {proving ? "Waiting for signature…" : "Open owner view"}
              </PillButton>
            ) : (
              <PillButton className="mt-4" onClick={wallet.login} disabled={!wallet.configured || wallet.authenticated}>
                {wallet.authenticated ? "This wallet isn't the shop's" : "Sign in as the owner"}
              </PillButton>
            )}
            {proofError ? <p className="mt-2 text-[13px] text-red">{proofError}</p> : null}
          </GlassCard>
        ) : (
          <>
            <PaymentNotice notice={paidNotice} lang={announcer.settings.lang} />
            <GlassCard strong className="relative p-5">
              <PaidFlash id={paidNotice?.id ?? null} />
              <p className="text-[14px] text-sub">
                Today&apos;s takings · {snap?.takings.count ?? 0} order{snap?.takings.count === 1 ? "" : "s"}
              </p>
              <div className="mt-2">
                <Amount key={snap?.takings.totalSen ?? 0} sen={snap?.takings.totalSen ?? 0} countUp className="text-[52px]" />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {Object.entries(snap?.takings.byMint ?? {}).map(([mint, base]) => {
                  const t = tokenByMint(publicConfig.cluster, mint);
                  const rate = t?.symbol === "USDT" ? prices.data?.myrPerUsdt : prices.data?.myrPerUsdc;
                  const approx = t && t.peg === "USD" && rate ? usdBaseToSen(BigInt(base), BigInt(rate), t.decimals) : null;
                  return (
                    <span
                      key={mint}
                      className="rounded-full px-2.5 py-1 text-[12px] font-bold"
                      style={{
                        background: t?.symbol === "MYRC" ? "var(--chip-gold-bg)" : "var(--chip-blue-bg)",
                        color: t?.symbol === "MYRC" ? "var(--gold-text)" : "var(--blue-text)",
                      }}
                    >
                      {t?.symbol ?? "Token"} {formatUnits(BigInt(base), t?.decimals ?? 6, 2)}
                      {approx !== null ? ` ≈ ${formatRinggit(approx)}` : ""}
                    </span>
                  );
                })}
              </div>
              <p className="mt-3 text-[13px] text-sub">In your own wallet · arrives in seconds · no Splashz payment fees</p>
            </GlassCard>

            <AnnounceCard a={announcer} />

            <h2 data-rise className="px-1 text-[15px] font-semibold text-sub">
              Orders
            </h2>
            <GlassCard className="px-4 py-1">
              {error ? <p className="py-4 text-[14px] text-red">{error}</p> : null}
              {serveError ? (
                <p role="alert" className="py-3 text-[14px] font-semibold text-red">
                  {serveError}
                </p>
              ) : null}
              {snap && snap.orders.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-4 text-center">
                  <ZekeArt name="zeke-cafe" width={120} />
                  <p className="text-[14px] text-sub">No orders yet today.</p>
                </div>
              ) : null}
              <ul>
                <AnimatePresence initial={false}>
                  {(snap?.orders ?? []).slice(0, 30).map((o, i) => (
                    <motion.li
                      key={o.id}
                      layout
                      initial={{ opacity: 0, y: -14, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.42, ease: EASE.enter } }}
                      className={cn("flex items-center gap-3 py-3.5", i > 0 && "border-t border-line")}
                    >
                      <Orb tone={o.servedAt ? "teal" : "gold"} size="md">
                        <Receipt size={20} weight="fill" />
                      </Orb>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[16px] font-bold">
                          <span>#{String(o.orderSeq).padStart(4, "0")}</span>
                          <span>{tableLabel(o.table)}</span>
                          <span
                            className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                            style={
                              o.servedAt
                                ? { background: "var(--chip-neutral-bg)", color: "var(--text-sub)" }
                                : { background: "var(--chip-gold-bg)", color: "var(--gold-text)" }
                            }
                          >
                            {o.servedAt ? "Served" : "New"}
                          </span>
                          {/* D53: one table's shares are one bill. The feed
                              carries only paid orders, so counting the ones
                              here against the share count tells the café
                              whether the table has settled. */}
                          {o.split ? (
                            <span
                              className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                              style={{ background: "var(--chip-neutral-bg)", color: "var(--text-sub)" }}
                            >
                              {`Split · ${(snap?.orders ?? []).filter((x) => x.split?.groupId === o.split?.groupId).length} of ${o.split.ways} paid`}
                            </span>
                          ) : null}
                        </p>
                        <p className="truncate text-[13px] text-sub">{o.lines.map((l) => `${l.qty}× ${l.name}`).join(" · ")}</p>
                        <p className="text-[12px] text-sub">
                          Paid {o.paidAt ? formatMytTime(o.paidAt) : ""}
                          {o.payMint ? ` · in ${tokenByMint(publicConfig.cluster, o.payMint)?.symbol ?? "tokens"}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="tabular text-[17px] font-bold">{formatRinggit(o.totalSen)}</span>
                        {!o.servedAt ? (
                          <button
                            type="button"
                            onClick={() => serve(o.id)}
                            disabled={serving === o.id}
                            aria-label={`Mark order ${String(o.orderSeq).padStart(4, "0")} served`}
                            className="btn-secondary press inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-[13px] font-semibold disabled:opacity-45"
                          >
                            <Check size={14} weight="bold" />
                            {serving === o.id ? "Saving…" : "Mark served"}
                          </button>
                        ) : null}
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </GlassCard>

            <GlassCard className="p-4">
              <div className="flex items-center gap-3">
                <Orb tone="green" size="md">
                  <Plant size={20} weight="fill" />
                </Orb>
                <div className="flex-1">
                  <p className="text-[16px] font-bold">At closing: move USDC to Earn</p>
                  <p className="text-[13px] text-sub">
                    MYRC stays for change and costs
                    {earnBps !== null ? ` · ~${(earnBps / 100).toFixed(1)}% a year on USDC, variable` : ""}
                  </p>
                </div>
              </div>
              {walletUsdc > 0n ? (
                <PillLink href="/grow?deposit=all" variant="secondary" className="mt-3 w-full">
                  Move USDC to Earn
                </PillLink>
              ) : null}
              {walletUsdc > 0n ? null : (
                <p className="mt-3 text-[13px]">Your takings are in MYRC. Earn takes USDC, so there&apos;s nothing to move yet.</p>
              )}
              <p className="mt-2 text-[12px] text-sub">
                {walletUsdc > 0n ? `${formatUnits(walletUsdc, usdc?.decimals ?? 6, 2)} USDC in the shop wallet · ` : ""}
                Interest-based, not Shariah-compliant in our assessment · withdraw any time
              </p>
            </GlassCard>
          </>
        )}
      </RiseIn>
    </main>
  );
}
