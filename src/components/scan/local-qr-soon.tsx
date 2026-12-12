import Link from "next/link";
import { CaretRight, IdentificationCard, QrCode, Storefront } from "@/components/icons";
import { ComingSoon } from "@/components/shell/coming-soon";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { LOCAL_QR_INFO, type LocalQrNetwork } from "@/lib/qr";

/**
 * A national bank QR (DuitNow, QRIS, PromptPay, QR Ph, PayNow, VietQR) was
 * scanned. Paying them needs a licensed payments partner and a one-time
 * identity check, so it's "Coming soon" and nothing was paid.
 */
export function LocalQrSoon({ network }: { network: LocalQrNetwork }) {
  const { name, country } = LOCAL_QR_INFO[network];
  return (
    <>
      <div data-rise>
        <ComingSoon
          art="scan"
          tone="red"
          icon={<QrCode size={28} weight="bold" />}
          title={`Paying ${name} shops is coming soon`}
          body={`This is a bank QR from ${country}. We'll support it through a licensed payments partner. No payment was made.`}
        >
          <Link href="/scan" className="btn-secondary press mt-1 inline-flex min-h-11 items-center rounded-full px-5 font-semibold">
            Scan a Splashz table QR instead
          </Link>
        </ComingSoon>
      </div>
      <GlassCard className="mt-3">
        <Link href="/me/verify" className="press flex min-h-16 items-center gap-3 p-4">
          <Orb tone="teal" size="md">
            <IdentificationCard size={20} weight="fill" />
          </Orb>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-bold">You&apos;ll verify once first</span>
            <span className="block text-[13px] text-sub">Bank QRs, the card and bank cash-out need a one-time ID check. Sending USDC doesn&apos;t.</span>
          </span>
          <CaretRight size={16} aria-hidden="true" />
        </Link>
      </GlassCard>
      <GlassCard className="mt-3">
        <Link href="/shops" className="press flex min-h-16 items-center gap-3 p-4">
          <Orb tone="gold" size="md">
            <Storefront size={20} weight="fill" />
          </Orb>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-bold">Shops on Splashz Menus work today</span>
            <span className="block text-[13px] text-sub">Pay them in MYRC or USDC from your own wallet</span>
          </span>
          <CaretRight size={16} aria-hidden="true" />
        </Link>
      </GlassCard>
    </>
  );
}
