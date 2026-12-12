"use client";

import { useEffect, useState } from "react";
import { Export, HourglassMedium, X } from "@/components/icons";
import { ZekeArt } from "@/components/zeke/zeke-art";
import { SuccessTick } from "@/components/pay/success-tick";
import { GlassCard } from "@/components/glass/glass-card";
import { Amount } from "@/components/glass/amount";
import { RiseIn } from "@/components/glass/rise";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { DemoShopBanner } from "@/components/shell/judge-chip";
import { formatRinggit, formatUnits } from "@/lib/money";
import { linesTotalSen } from "@/lib/orders/state";
import { networkFeeLabel } from "@/lib/fees";
import { solscanTx, publicConfig } from "@/lib/config";
import { tokenByMint } from "@/lib/solana/tokens";
import { formatMytDateTime, rateLine, tableLabel } from "@/lib/orders/pay";
import { cn } from "@/lib/cn";
import type { OrderView } from "@/server/orders";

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
  const pay = order.payMint ? tokenByMint(publicConfig.cluster, order.payMint) : settle;
  const paid = order.status === "paid";
  const settleText = `${formatUnits(BigInt(order.settleAmountBase), settle?.decimals ?? 6, 2)} ${settle?.symbol ?? ""}`;
  const paidWith =
    order.payAmountBase && pay ? `${formatUnits(BigInt(order.payAmountBase), pay.decimals, 2)} ${pay.symbol}` : settleText;
  const swapped = Boolean(order.payMint && order.payMint !== order.settleMint);
  // Four order states, three things worth saying. "Checking on Solana" covers
  // created and pending: the payment is out there and not confirmed yet, and
  // the screen is already polling verify to find out.
  const status: { text: string; bg: string; fg: string } = paid
    ? { text: "Paid", bg: "var(--chip-green-bg)", fg: "var(--green-text)" }
    : order.status === "expired"
      ? { text: "Expired", bg: "var(--chip-red-bg)", fg: "var(--red-text)" }
      : { text: "Checking on Solana", bg: "var(--chip-gold-bg)", fg: "var(--gold-text)" };
  // ReactNode, not string: the status is a pill.
  const rows: Array<{ label: string; value: React.ReactNode }> = [
    {
      label: "Payment status",
      value: (
        <span className="rounded-full px-2 py-0.5 text-[12px] font-bold" style={{ background: status.bg, color: status.fg }}>
          {status.text}
        </span>
      ),
    },
    { label: paid ? "Paid with" : "Paying with", value: paidWith },
    ...(swapped ? [{ label: "Café got", value: settleText }] : []),
    ...(order.payRateMicro && pay ? [{ label: "Rate", value: rateLine(pay.symbol, BigInt(order.payRateMicro)) }] : []),
    { label: "Network fee", value: networkFeeLabel() },
    { label: "Order", value: `#${String(order.orderSeq).padStart(4, "0")} · ${tableLabel(order.table)}` },
  ];
  const time = order.paidAt ?? order.createdAt;

  async function share() {
    const text = `Paid ${order.shop.name} ${formatRinggit(order.totalSen)} with Splashz`;
    if (navigator.share) await navigator.share({ title: "Splashz receipt", text, url: location.href }).catch(() => {});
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
            <SuccessTick />
          ) : (
            <span className={cn("orb orb-round h-24 w-24", order.status === "expired" ? "orb-red" : "orb-gold")}>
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
            {order.shop.name} has your order. Saved to Recent activity.
          </p>
        ) : null}
        {paid ? (
          <div data-rise>
            <ZekeArt name="zeke-celebrate" width={112} />
          </div>
        ) : null}

        <GlassCard className="mt-4 w-full px-4 py-1 text-left">
          {/* One row per item, as the order screen showed them before paying,
              so the receipt can be checked against what was ordered rather
              than taken on trust. Same shape as pay-review's breakdown. */}
          {order.lines.length > 0 ? (
            <ul aria-label="What was ordered" className="py-2">
              {order.lines.map((l) => (
                <li key={l.itemId} className="flex items-start justify-between gap-3 py-1.5 text-[15px]">
                  <span className="min-w-0">
                    {l.qty} × {l.name}
                  </span>
                  <span className="tabular shrink-0 font-semibold">{formatRinggit(l.lineSen)}</span>
                </li>
              ))}
              <li className="mt-1 flex items-center justify-between gap-3 border-t border-line py-2.5 text-[15px]">
                <span className="text-sub">Total</span>
                <span className="tabular font-semibold">{formatRinggit(linesTotalSen(order.lines))}</span>
              </li>
            </ul>
          ) : null}
          {/* The first dl row draws no top border of its own (i > 0), so the
              divider under Total has to come from here. */}
          <dl className={order.lines.length > 0 ? "border-t border-line" : undefined}>
            {rows.map((r, i) => (
              <div key={r.label} className={cn("flex items-start justify-between gap-4 py-3 text-[15px]", i > 0 && "border-t border-line")}>
                <dt className="text-sub">{r.label}</dt>
                <dd className="max-w-[65%] text-right font-semibold">{r.value}</dd>
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-line py-3 text-[15px]">
              <dt className="text-sub">Solana transaction</dt>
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
            <div className="flex items-center justify-between border-t border-line py-3 text-[15px]">
              <dt className="text-sub">Time</dt>
              <dd className="font-semibold">{formatMytDateTime(time)}</dd>
            </div>
          </dl>
        </GlassCard>
      </RiseIn>

      <div className="mt-6 grid grid-cols-[1fr_1.4fr] gap-3">
        <PillButton variant="secondary" size="lg" onClick={share}>
          <Export size={20} /> Share
        </PillButton>
        {order.status === "expired" ? (
          <PillLink href={`/m/${order.shop.slug}/t/${encodeURIComponent(order.table)}`} size="lg">
            Order again
          </PillLink>
        ) : (
          <PillLink href="/" size="lg">
            Done
          </PillLink>
        )}
      </div>
    </main>
  );
}
