import Link from "next/link";
import { CaretRight, QrCode, Storefront } from "@/components/icons";
import { SubPage } from "@/components/shell/sub-page";
import { ComingSoon } from "@/components/shell/coming-soon";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";

export const metadata = { title: "Solana Pay" };

// Splash reads Solana Pay links and plain Solana addresses but can't pay
// them yet: sending goes to @handles only. Nothing is paid from here.

export default async function SolanaPayPage({ searchParams }: { searchParams: Promise<{ request?: string }> }) {
  const { request } = await searchParams;
  const address = request === "address";
  return (
    <SubPage title="Solana Pay" back="/scan">
      <div data-rise>
        <ComingSoon
          art="scan"
          tone="violet"
          icon={<QrCode size={28} weight="bold" />}
          title={address ? "Sending to a Solana address is coming soon" : "Paying a Solana Pay request is coming soon"}
          body={
            address
              ? "That QR is a Solana address. For now you can send to a Splashz @handle. No payment was made."
              : "That QR is a Solana Pay request. Splashz can't pay these yet. No payment was made."
          }
        >
          <Link href="/send" className="btn-secondary press mt-1 inline-flex min-h-11 items-center rounded-full px-5 font-semibold">
            Send to an @handle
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
            <span className="block text-[13px] text-sub">Scan their table QR to order and pay</span>
          </span>
          <CaretRight size={16} aria-hidden="true" />
        </Link>
      </GlassCard>
    </SubPage>
  );
}
