import Link from "next/link";
import { CaretRight, QrCode, Storefront } from "@phosphor-icons/react/dist/ssr";
import { SubPage } from "@/components/shell/sub-page";
import { ComingSoon } from "@/components/shell/coming-soon";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";

export const metadata = { title: "DuitNow" };

export default function DuitNowPage() {
  return (
    <SubPage title="DuitNow" back="/scan">
      <div data-rise>
        <ComingSoon
          tone="red"
          icon={<QrCode size={28} weight="bold" />}
          title="Paying DuitNow shops is coming soon"
          body="We'll support DuitNow QR through a licensed payments partner. No payment was made."
        >
          <Link href="/scan" className="btn-secondary press mt-1 inline-flex min-h-11 items-center rounded-full px-5 font-semibold">
            Scan a Splashz table QR instead
          </Link>
        </ComingSoon>
      </div>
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
    </SubPage>
  );
}
