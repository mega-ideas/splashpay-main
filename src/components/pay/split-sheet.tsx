"use client";

import { useEffect, useState } from "react";
import { Sheet } from "@/components/glass/sheet";
import { QrSvg } from "@/components/pay/qr-svg";
import { Amount } from "@/components/glass/amount";
import { CheckCircle } from "@/components/icons";
import { payRequestUrl } from "@/lib/qr";
import { cn } from "@/lib/cn";
import type { CreatedSplit, SplitShare } from "@/server/orders";

/**
 * One café bill as one QR per person (D53).
 *
 * Each share is an ordinary order with its own Solana Pay code, so everyone
 * scans their own and pays from their own wallet - the money goes from each
 * payer straight to the café, and Splashz never holds any of it. A share that
 * nobody pays expires on its own without touching the ones that were paid.
 *
 * One code is shown at a time on purpose: five codes at 390 px are too dense
 * to scan off a phone screen, and the table passes the phone round anyway.
 */
export function SplitSheet({
  open,
  onClose,
  split,
  shopName,
}: {
  open: boolean;
  onClose: () => void;
  split: CreatedSplit;
  shopName: string;
}) {
  const [shares, setShares] = useState<SplitShare[]>(split.shares);
  const [showing, setShowing] = useState(0);
  // Whether the person has chosen a share themselves. Until they do, the
  // sheet follows the table: it shows the first share still to be paid,
  // because a code nobody has used yet is the only thing anyone needs to
  // look at. Once they tap a share it stays put - moving the code out from
  // under a phone that is mid-scan would be worse than showing a paid one.
  const [chosen, setChosen] = useState(false);

  // The shares settle on the shop's own ledger, so the table's screen learns
  // about a payment the same way the café's board does: by asking.
  useEffect(() => {
    if (!open) return;
    const ac = new AbortController();
    const tick = async () => {
      try {
        const r = await fetch(`/api/split/${split.groupId}`, { signal: ac.signal, cache: "no-store" });
        if (r.ok) setShares(((await r.json()) as CreatedSplit).shares);
      } catch {
        /* a dropped poll is not an error worth showing the table */
      }
    };
    void tick();
    const id = setInterval(tick, 4_000);
    return () => {
      ac.abort();
      clearInterval(id);
    };
  }, [open, split.groupId]);

  const paid = shares.filter((s) => s.status === "paid").length;
  const firstUnpaid = shares.findIndex((s) => s.status !== "paid");
  // Everyone paid: there is no code left to show, so stay where we are.
  const shown = chosen || firstUnpaid < 0 ? showing : firstUnpaid;
  const link = typeof window === "undefined" ? null : payRequestUrl(window.location.origin, shares[shown]?.orderId ?? "");
  const current = shares[shown];

  return (
    <Sheet open={open} onClose={onClose} title="Split the table">
      <div className="flex flex-col gap-4 pb-2">
        <div className="text-center">
          <Amount sen={split.totalSen} name="The whole bill" className="text-[30px] !font-semibold" />
          <p className="mt-1 text-[14px] text-sub">
            {shopName} · {paid} of {split.ways} paid
          </p>
        </div>

        <div role="tablist" aria-label="Whose share to show" className="flex justify-center gap-2">
          {shares.map((s, i) => (
            <button
              key={s.orderId}
              type="button"
              role="tab"
              aria-selected={i === shown}
              aria-label={`${s.label}, ${s.status === "paid" ? "paid" : "not paid yet"}`}
              onClick={() => {
                setChosen(true);
                setShowing(i);
              }}
              className={cn(
                "press grid size-11 place-items-center rounded-full text-[15px] font-bold",
                i === shown ? "text-ink" : "text-sub",
              )}
              style={{
                borderRadius: 999,
                background: s.status === "paid" ? "var(--chip-green-bg)" : i === shown ? "var(--surface)" : "transparent",
                color: s.status === "paid" ? "var(--green-text)" : undefined,
              }}
            >
              {s.status === "paid" ? <CheckCircle size={20} weight="fill" aria-hidden="true" /> : i + 1}
            </button>
          ))}
        </div>

        {current ? (
          <div className="flex flex-col items-center gap-3">
            {/* The share is named right here, so the amount beside it is not
                named again: a screen reader should hear "Share 1 of 3,
                RM 4.17" once, not twice. */}
            <p className="text-[15px] font-semibold">
              {current.label} · <Amount sen={current.shareSen} className="!text-[15px] !font-semibold" />
            </p>

            {current.status === "paid" ? (
              <div
                className="grid h-[240px] w-[240px] place-items-center rounded-3xl text-center"
                style={{ background: "var(--chip-green-bg)", color: "var(--green-text)" }}
              >
                <div>
                  <CheckCircle size={44} weight="fill" aria-hidden="true" />
                  <p className="mt-2 text-[15px] font-bold">Paid</p>
                </div>
              </div>
            ) : link ? (
              <QrSvg value={link} label={`Solana Pay code for ${current.label}`} className="w-[240px]" />
            ) : (
              <div className="h-[240px] w-[240px] animate-pulse rounded-3xl bg-white/60" aria-hidden="true" />
            )}
          </div>
        ) : null}

        <p className="text-center text-[13px] text-sub">
          Everyone scans their own share and pays from their own wallet. Splashz never holds your money.
        </p>
      </div>
    </Sheet>
  );
}
