"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Plant, Receipt, LockKey } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { Amount } from "@/components/glass/amount";
import { RiseIn } from "@/components/glass/rise";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { DemoShopBanner } from "@/components/shell/judge-chip";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useStored } from "@/lib/client/storage";
import { encodeProof, ownerMessage } from "@/lib/owner-auth";
import { formatRinggit, formatUnits } from "@/lib/money";
import { EASE } from "@/lib/motion";
import { publicConfig } from "@/lib/config";
import { tokenByMint } from "@/lib/solana/tokens";
import { cn } from "@/lib/cn";
import type { OrderView } from "@/server/orders";

interface Snapshot {
  orders: OrderView[];
  takings: { count: number; totalSen: number; byMint: Record<string, string> };
}

const PROOF_KEY = (slug: string) => `splash-owner-proof:${slug}`;

function useFeed(slug: string, proof: string | null, enabled: boolean) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState<"stream" | "poll" | "off">("off");

  useEffect(() => {
    if (!enabled) return;
    const qs = proof ? `?proof=${encodeURIComponent(proof)}` : "";
    let poll: number | null = null;
    let es: EventSource | null = null;

    const startPolling = () => {
      setLive("poll");
      const tick = async () => {
        const r = await fetch(`/api/shops/${slug}/feed${qs ? `${qs}&` : "?"}mode=poll`, { cache: "no-store" });
        const body = await r.json();
        if (!r.ok) setError(body.error ?? "Couldn't load orders.");
        else setSnap(body);
      };
      void tick();
      poll = window.setInterval(tick, 3000);
    };

    if (typeof EventSource !== "undefined") {
      es = new EventSource(`/api/shops/${slug}/feed${qs}`);
      es.addEventListener("snapshot", (e) => {
        setSnap(JSON.parse((e as MessageEvent).data));
        setLive("stream");
        setError(null);
      });
      es.addEventListener("paid", (e) => {
        const o = JSON.parse((e as MessageEvent).data) as OrderView;
        setSnap((s) => {
          if (!s || s.orders.some((x) => x.id === o.id)) return s;
          const byMint = { ...s.takings.byMint, [o.settleMint]: (BigInt(s.takings.byMint[o.settleMint] ?? "0") + BigInt(o.settleAmountBase)).toString() };
          return { orders: [o, ...s.orders], takings: { count: s.takings.count + 1, totalSen: s.takings.totalSen + o.totalSen, byMint } };
        });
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
      es?.close();
      if (poll !== null) window.clearInterval(poll);
    };
  }, [slug, proof, enabled]);

  return { snap, error, live };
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

  const isOwner = Boolean(wallet.address && wallet.address === shop.wallet);
  const allowed = openToAll || Boolean(proof);
  const { snap, error, live } = useFeed(shop.slug, proof, allowed);

  const prove = useCallback(async () => {
    setProofError(null);
    setProving(true);
    try {
      const issuedAt = new Date().toISOString();
      const sig = await wallet.signMessage(new TextEncoder().encode(ownerMessage(shop.slug, shop.wallet, issuedAt)));
      const p = encodeProof({ issuedAt, signature: btoa(String.fromCharCode(...sig)) });
      sessionStorage.setItem(PROOF_KEY(shop.slug), p);
      setProof(p);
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
            <GlassCard strong className="p-5">
              <p className="text-[14px] text-sub">
                Today&apos;s takings · {snap?.takings.count ?? 0} order{snap?.takings.count === 1 ? "" : "s"}
              </p>
              <div className="mt-2">
                <Amount key={snap?.takings.totalSen ?? 0} sen={snap?.takings.totalSen ?? 0} countUp className="text-[52px]" />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {Object.entries(snap?.takings.byMint ?? {}).map(([mint, base]) => {
                  const t = tokenByMint(publicConfig.cluster, mint);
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
                    </span>
                  );
                })}
              </div>
              <p className="mt-3 text-[13px] text-sub">In your own wallet · arrives in seconds · no Splash fees</p>
            </GlassCard>

            <h2 data-rise className="px-1 text-[15px] font-semibold text-sub">
              New orders
            </h2>
            <GlassCard className="px-4 py-1">
              {error ? <p className="py-4 text-[14px] text-red">{error}</p> : null}
              {snap && snap.orders.length === 0 ? <p className="py-4 text-[14px] text-sub">No orders yet today.</p> : null}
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
                      <Orb tone={i % 2 === 0 ? "gold" : "teal"} size="md">
                        <Receipt size={20} weight="fill" />
                      </Orb>
                      <div className="min-w-0 flex-1">
                        <p className="text-[16px] font-bold">
                          #{String(o.orderSeq).padStart(4, "0")} · Table {o.table}
                        </p>
                        <p className="truncate text-[13px] text-sub">{o.lines.map((l) => `${l.qty}× ${l.name}`).join(" · ")}</p>
                      </div>
                      <span className="tabular text-[17px] font-bold">{formatRinggit(o.totalSen)}</span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </GlassCard>

            <GlassCard className="flex items-center gap-3 p-4">
              <Orb tone="green" size="md">
                <Plant size={20} weight="fill" />
              </Orb>
              <div className="flex-1">
                <p className="text-[16px] font-bold">Move today&apos;s USDC to Earn</p>
                <p className="text-[13px] text-sub">MYRC stays for change · interest-based, not Shariah</p>
              </div>
              <PillLink href="/grow?deposit=all" variant="secondary">
                Move
              </PillLink>
            </GlassCard>
          </>
        )}
      </RiseIn>
    </main>
  );
}
