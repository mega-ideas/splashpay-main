import type { Metadata } from "next";
import { Camera, Sparkle } from "@phosphor-icons/react/dist/ssr";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { SetupFrame } from "@/components/business/setup-frame";
import { OwnerSession } from "@/components/business/owner-session";
import { MenuEditor, StepNext } from "@/components/business/forms";
import { Chip } from "@/components/shops/shop-bits";
import { getDemoShop } from "@/server/shops-directory";
import { formatRinggit } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Menu from a photo" };

// Type your menu in (prices in ringgit, saved as whole sen, each with an
// optional category). It is saved when the owner continues. Reading a photo
// of the menu is coming soon: no photo is taken or sent. The example list is
// the real menu of the demo shop, clearly labelled.

export default async function ShopMenuPhotoPage() {
  const demo = await getDemoShop().catch(() => null);
  return (
    <SetupFrame slug="menu-photo" nextLabel="Table QR codes" next={<StepNext step="menu" href="/business/shop/tables" label="Table QR codes" />}>
      <GlassCard className="flex flex-col items-start gap-3 p-5">
        <div className="flex w-full items-center gap-3">
          <Orb tone="violet" size="lg">
            <Sparkle size={26} weight="fill" />
          </Orb>
          <h2 className="min-w-0 flex-1 text-[18px] font-bold leading-tight">Snap your menu, Zeke drafts it</h2>
          <Chip tone="gold">Coming soon</Chip>
        </div>
        <p className="text-[15px] text-sub">For now, type your items below. You confirm every name and price.</p>
        <PillButton disabled variant="secondary">
          <Camera size={18} weight="fill" />
          Take a photo
        </PillButton>
      </GlassCard>

      <OwnerSession>
        <MenuEditor />
      </OwnerSession>

      {demo && demo.menu.length > 0 ? (
        <section data-rise aria-labelledby="example-heading" className="flex flex-col gap-2">
          <h2 id="example-heading" className="px-1 text-[15px] font-semibold">
            Example: the menu of {demo.shop.isDemo ? "Demo shop by Move Labs" : demo.shop.name}
          </h2>
          <ul aria-label="Example menu" className="glass flex flex-col divide-y divide-line">
            {demo.menu.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[15px]">
                <span className="min-w-0 truncate font-semibold">{m.name}</span>
                <span className="tabular shrink-0">{formatRinggit(m.priceMyrSen)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </SetupFrame>
  );
}
