"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Sheet } from "@/components/glass/sheet";
import { QrSvg } from "@/components/pay/qr-svg";
import { Amount } from "@/components/glass/amount";
import { watchOrder } from "@/lib/client/pay";
import { payRequestUrl } from "@/lib/qr";

/**
 * The payment QR for one order: a Solana Pay transaction request any wallet
 * can scan - Phantom on another phone, a desktop wallet at the counter.
 *
 * Nothing here signs. The wallet that scans fetches the transaction from
 * /api/pay/<orderId>, which builds it for whatever account that wallet names,
 * and pays from its own balance. This screen only watches the shop's ledger
 * until the order settles, then sends the customer to the receipt they show
 * the café - the same receipt an on-phone payment produces.
 */
export function PayQrSheet({
  open,
  onClose,
  orderId,
  shopName,
  orderSeq,
  totalSen,
}: {
  open: boolean;
  onClose: () => void;
  orderId: string;
  shopName: string;
  orderSeq: number;
  totalSen: number;
}) {
  const router = useRouter();

  // The QR has to carry a URL the scanning phone can reach, and that is
  // whatever host this page was served from - a tunnel today, a real domain
  // later. Only the browser knows it. This sheet is mounted after the order
  // POST, so it never server-renders; the guard is there for safety, not
  // because a server pass is expected.
  // payRequestUrl has the spec's rules about encoding and HTTPS.
  const link = typeof window === "undefined" ? null : payRequestUrl(window.location.origin, orderId);

  useEffect(() => {
    if (!open) return;
    const ac = new AbortController();
    watchOrder(orderId, ac.signal).then((v) => {
      if (v?.status === "paid" || v?.status === "expired") router.push(`/receipt/${orderId}`);
    });
    return () => ac.abort();
  }, [open, orderId, router]);

  return (
    <Sheet open={open} onClose={onClose} title="Pay with QR">
      <div className="flex flex-col items-center gap-4 pb-2">
        <div className="text-center">
          <Amount sen={totalSen} className="text-[34px] !font-semibold" />
          <p className="mt-1 text-[14px] text-sub">
            {shopName} · order #{String(orderSeq).padStart(4, "0")}
          </p>
        </div>

        {link ? (
          <QrSvg value={link} label={`Solana Pay code for order ${orderSeq}`} className="w-[240px]" />
        ) : (
          <div className="h-[240px] w-[240px] animate-pulse rounded-3xl bg-white/60" aria-hidden="true" />
        )}

        <p className="text-center text-[14.5px] leading-relaxed text-sub">
          Scan this with any Solana wallet to pay this bill.
          <br />
          <span className="text-ink">Keep this open</span> — it turns into your receipt the moment it&apos;s paid.
        </p>

        <p className="flex items-center gap-2 text-[13px] text-sub" aria-live="polite">
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" style={{ background: "var(--accent)" }} />
            <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: "var(--accent)" }} />
          </span>
          Waiting for payment…
        </p>
      </div>
    </Sheet>
  );
}
