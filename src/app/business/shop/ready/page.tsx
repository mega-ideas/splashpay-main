import type { Metadata } from "next";
import { CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillLink } from "@/components/glass/pill-button";
import { SetupFrame } from "@/components/business/setup-frame";
import { getDemoShop } from "@/server/shops-directory";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your shop is ready" };

// Design only: shows what the last screen will say. No shop was created.

const ROWS: Array<[string, string]> = [
  ["In Shops on Splash", "After a Splash admin approves it"],
  ["Menu", "The items you confirmed"],
  ["Table QR codes", "One per table, plus takeaway"],
  ["Shop wallet", "Your own · only you hold the key"],
];

export default async function ShopReadyPage() {
  const demo = await getDemoShop().catch(() => null);
  return (
    <SetupFrame slug="ready" nextLabel="Done">
      <GlassCard className="flex flex-col items-start gap-3 p-5">
        <Orb tone="green" size="lg">
          <CheckCircle size={28} weight="fill" />
        </Orb>
        <h2 className="text-[20px] font-bold leading-tight">Stick the codes on your tables</h2>
        <p className="text-[15px] text-sub">New orders show up on your phone with the items and the payment.</p>
      </GlassCard>

      <dl data-rise className="glass flex flex-col divide-y divide-line">
        {ROWS.map(([k, v]) => (
          <div key={k} className="flex items-start justify-between gap-3 px-4 py-3 text-[15px]">
            <dt className="text-sub">{k}</dt>
            <dd className="text-right font-semibold">{v}</dd>
          </div>
        ))}
      </dl>

      {demo && demo.shop.isDemo ? (
        <div data-rise className="flex flex-col gap-2">
          <p className="px-1 text-[14px] text-sub">See it working today on Demo shop by Move Labs:</p>
          <PillLink href={`/shops/${demo.shop.slug}`} variant="secondary">
            Open the demo shop
          </PillLink>
          <PillLink href={`/shop/${demo.shop.slug}`} variant="secondary">
            Its orders and takings
          </PillLink>
        </div>
      ) : null}
    </SetupFrame>
  );
}
