"use client";

import { useState } from "react";
import { Check, Export, HourglassMedium, LockSimple } from "@phosphor-icons/react";
import { SuccessTick } from "@/components/pay/success-tick";
import { GlassCard } from "@/components/glass/glass-card";
import { Amount } from "@/components/glass/amount";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { formatRinggit, formatUnits } from "@/lib/money";
import { solscanTx } from "@/lib/config";
import { networkFeeLabel } from "@/lib/fees";
import { cn } from "@/lib/cn";
import {
  draftedBy,
  partyLine,
  seesItLine,
  shareText,
  type SendReceiptPrivate,
  type SendReceiptPublic,
} from "@/lib/transfers/receipt";

// The sent receipt (v7 SendPaid): one component for the Send success view
// and the lasting /receipt/send/[transferId] page. Without `mine` it shows
// only what the chain shows; with it, the @handles too.

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-MY", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

export function SentReceipt({
  receipt,
  mine,
  confirmed = true,
  shareUrl = null,
  unlock,
  doneHref = "/",
  className,
}: {
  receipt: SendReceiptPublic;
  mine: SendReceiptPrivate | null;
  /** False while Solana is still confirming it. */
  confirmed?: boolean;
  /** Absolute or relative link to the lasting receipt, for Share. */
  shareUrl?: string | null;
  /** Offer "Show names" (a wallet proof) when this browser may be a party. */
  unlock?: { onClick: () => void; busy: boolean; error: string | null } | null;
  doneHref?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const role = mine?.role ?? null;
  const tokenAmt = `${formatUnits(BigInt(receipt.amountBase), receipt.decimals, 2)} ${receipt.symbol}`;
  const sen = receipt.myrSen !== null ? BigInt(receipt.myrSen) : null;

  const title =
    role === "sender"
      ? `${confirmed ? "Sent" : "Sending"} to ${mine?.toHandle ? `@${mine.toHandle}` : partyLine(null, receipt.to)}`
      : role === "receiver"
        ? `Received from ${mine?.fromHandle ? `@${mine.fromHandle}` : partyLine(null, receipt.from)}`
        : confirmed
          ? "Sent on Solana"
          : "Checking on Solana…";

  const rows: Array<{ label: string; value: React.ReactNode }> = [
    { label: "Paid with", value: tokenAmt },
    ...(role !== "sender" ? [{ label: "From", value: partyLine(mine?.fromHandle, receipt.from) }] : []),
    ...(role !== "receiver" ? [{ label: "To", value: partyLine(mine?.toHandle, receipt.to) }] : []),
    { label: "Network fee", value: networkFeeLabel() },
  ];
  const drafted = draftedBy(mine?.via, role);
  if (drafted) rows.push({ label: "Drafted by", value: drafted });
  rows.push({
    label: "Solana transaction",
    value: receipt.txSig ? (
      <a href={solscanTx(receipt.txSig)} target="_blank" rel="noreferrer" className="-my-3 inline-flex min-h-11 items-center font-semibold text-teal underline-offset-2 hover:underline">
        View on Solscan
      </a>
    ) : (
      <span className="text-sub">Waiting</span>
    ),
  });
  rows.push({ label: "Time", value: <span suppressHydrationWarning>{when(receipt.at)}</span> });
  const sees = confirmed ? seesItLine(mine?.toHandle, role) : null;

  async function share() {
    const text = shareText({ rm: sen !== null ? formatRinggit(sen) : null, token: tokenAmt, sent: role !== "receiver" });
    const url = shareUrl ? new URL(shareUrl, window.location.origin).toString() : undefined;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Splashz receipt", text, url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url ? `${text} ${url}` : text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* nothing to fall back to */
    }
  }

  return (
    <div className={cn("flex flex-col items-center gap-3 text-center", className)}>
      <div data-rise className="my-2">
        {confirmed ? (
          <SuccessTick tone="blue" />
        ) : (
          <span className="orb orb-gold orb-round h-24 w-24">
            <HourglassMedium size={36} weight="fill" />
          </span>
        )}
      </div>
      <p data-rise className="text-[16px] text-sub">
        {title}
      </p>
      <div data-rise>
        {sen !== null ? (
          <Amount sen={sen} className="text-[52px]" countUp />
        ) : (
          <p className="amount text-[44px]">{tokenAmt}</p>
        )}
      </div>
      {sen !== null ? (
        <p data-rise className="text-[14px] text-sub">
          {tokenAmt}
        </p>
      ) : null}

      <GlassCard className="mt-3 w-full px-4 py-1 text-left">
        <dl aria-label="Receipt details">
          {rows.map((r, i) => (
            <div key={r.label} className={cn("flex items-center justify-between gap-4 py-3 text-[15px]", i > 0 && "border-t border-line")}>
              <dt className="text-sub">{r.label}</dt>
              <dd className="max-w-[62%] text-right font-semibold">{r.value}</dd>
            </div>
          ))}
        </dl>
      </GlassCard>

      {sees ? (
        <p data-rise className="text-[14px] font-semibold text-green">
          {sees}
        </p>
      ) : null}

      {!mine && unlock ? (
        <div className="flex w-full flex-col items-center gap-1.5">
          <PillButton variant="secondary" onClick={unlock.onClick} disabled={unlock.busy}>
            <LockSimple size={18} weight="bold" aria-hidden="true" />
            {unlock.busy ? "Confirming…" : "Show names"}
          </PillButton>
          <p className="text-[12px] text-sub">Only you and the other person can see names. You sign a message; it can&apos;t move money.</p>
          {unlock.error ? (
            <p role="alert" className="text-[13px] font-semibold text-red">
              {unlock.error}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4 grid w-full grid-cols-[1fr_1.4fr] gap-3">
        <PillButton variant="secondary" size="lg" onClick={share}>
          {copied ? <Check size={20} weight="bold" /> : <Export size={20} />}
          {copied ? "Copied" : "Share"}
        </PillButton>
        <PillLink href={doneHref} size="lg">
          Done
        </PillLink>
      </div>
    </div>
  );
}
