"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { Check, Export, HourglassMedium, X } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Amount } from "@/components/glass/amount";
import { RiseIn } from "@/components/glass/rise";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { DemoShopBanner } from "@/components/shell/judge-chip";
import { formatUnits } from "@/lib/money";
import { POP_SPRING } from "@/lib/motion";
import { solscanTx, publicConfig } from "@/lib/config";
import { tokenByMint } from "@/lib/solana/tokens";
import { cn } from "@/lib/cn";
import type { OrderView } from "@/server/orders";

function PaidTick() {
  const glow = useRef<HTMLDivElement>(null);
  // Success glow: one soft pulse behind the tick (spec 7a), GSAP, off under reduced motion.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          glow.current,
          { scale: 0.6, opacity: 0.75 },
          { scale: 1.8, opacity: 0, duration: 1.4, ease: "power2.out", delay: 0.15 },
        );
      });
      return () => mm.revert();
    },
    { scope: glow },
  );
  return (
    <div className="relative grid place-items-center">
      <div ref={glow} className="absolute h-28 w-28 rounded-full" style={{ background: "var(--orb-green)", filter: "blur(18px)", opacity: 0 }} aria-hidden="true" />
      <motion.span
        className="orb orb-green relative h-24 w-24"
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1, transition: POP_SPRING }}
      >
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/90 text-[var(--green-text)]" style={{ color: "#15925f" }}>
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1, transition: { ...POP_SPRING, delay: 0.12 } }}>
            <Check size={28} weight="bold" />
          </motion.span>
        </span>
      </motion.span>
    </div>
  );
}

export function ReceiptScreen({ initial }: { initial: OrderView }) {
  const [order, setOrder] = useState(initial);

  // Not paid yet? Keep checking (deposits and slow confirmations).
  useEffect(() => {
    if (order.status === "paid" || order.status === "expired") return;
    const id = window.setInterval(async () => {
      const r = await fetch(`/api/orders/${order.id}/verify`, { method: "POST", body: "{}", headers: { "content-type": "application/json" } });
      if (r.ok) {
        const body = (await r.json()) as { order: OrderView };
        setOrder(body.order);
      }
    }, 3000);
    return () => window.clearInterval(id);
  }, [order.id, order.status]);

  const settle = tokenByMint(publicConfig.cluster, order.settleMint);
  const paid = order.status === "paid";
  const rows = [
    { label: "Café got", value: `${formatUnits(BigInt(order.settleAmountBase), settle?.decimals ?? 6, 2)} ${settle?.symbol ?? ""}` },
    { label: "Order", value: `#${String(order.orderSeq).padStart(4, "0")} · Table ${order.table}` },
    { label: "Items", value: order.lines.map((l) => `${l.qty}× ${l.name}`).join(", ") },
  ];

  async function share() {
    const text = `Paid ${order.shop.name} RM ${(order.totalSen / 100).toFixed(2)} with Splash Pay`;
    if (navigator.share) await navigator.share({ title: "Splash receipt", text, url: location.href }).catch(() => {});
    else await navigator.clipboard?.writeText(`${text} ${location.href}`);
  }

  return (
    <main className="flex min-h-dvh flex-col px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-[calc(40px+env(safe-area-inset-top))]">
      <RiseIn className="flex flex-1 flex-col items-center gap-3 text-center">
        {order.shop.isDemo ? (
          <div data-rise className="w-full">
            <DemoShopBanner />
          </div>
        ) : null}
        <div data-rise className="my-2">
          {paid ? (
            <PaidTick />
          ) : (
            <span className={cn("orb h-24 w-24", order.status === "expired" ? "orb-red" : "orb-gold")}>
              {order.status === "expired" ? <X size={36} weight="bold" /> : <HourglassMedium size={36} weight="fill" />}
            </span>
          )}
        </div>
        <p data-rise className="text-[16px] text-sub">
          {paid ? `Paid to ${order.shop.name}` : order.status === "expired" ? "This order expired. No money moved." : "Checking on Solana…"}
        </p>
        <div data-rise>
          <Amount sen={order.totalSen} className="text-[56px]" />
        </div>
        {paid ? (
          <p data-rise className="text-[14px] font-semibold text-green">
            {order.shop.name} has your order
          </p>
        ) : null}

        <GlassCard className="mt-4 w-full px-4 py-1 text-left">
          <dl>
            {rows.map((r, i) => (
              <div key={r.label} className={cn("flex items-start justify-between gap-4 py-3 text-[15px]", i > 0 && "border-t border-line")}>
                <dt className="text-sub">{r.label}</dt>
                <dd className="max-w-[65%] text-right font-semibold">{r.value}</dd>
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-line py-3 text-[15px]">
              <dt className="text-sub">Solana</dt>
              <dd>
                {order.txSig ? (
                  <a href={solscanTx(order.txSig)} target="_blank" rel="noreferrer" className="font-semibold text-teal underline-offset-2 hover:underline">
                    View on Solscan
                  </a>
                ) : (
                  <span className="text-sub">Waiting</span>
                )}
              </dd>
            </div>
          </dl>
        </GlassCard>
      </RiseIn>

      <div className="mt-6 grid grid-cols-[1fr_1.4fr] gap-3">
        <PillButton variant="secondary" size="lg" onClick={share}>
          <Export size={20} /> Share
        </PillButton>
        <PillLink href="/" size="lg">
          Done
        </PillLink>
      </div>
    </main>
  );
}
