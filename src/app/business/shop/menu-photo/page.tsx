import type { Metadata } from "next";
import { Camera, Plus, Sparkle } from "@phosphor-icons/react/dist/ssr";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { SetupFrame } from "@/components/business/setup-frame";
import { getDemoShop } from "@/server/shops-directory";
import { formatRinggit } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Menu from a photo" };

// Design only: no photo is taken or sent. The example list is the real menu
// of the demo shop, clearly labelled, never presented as something Zeke read.

export default async function ShopMenuPhotoPage() {
  const demo = await getDemoShop().catch(() => null);
  return (
    <SetupFrame slug="menu-photo" nextLabel="Table QR codes">
      <GlassCard className="flex flex-col items-start gap-3 p-5">
        <Orb tone="violet" size="lg">
          <Sparkle size={26} weight="fill" />
        </Orb>
        <h2 className="text-[20px] font-bold leading-tight">Snap your menu, Zeke drafts it</h2>
        <p className="text-[15px] text-sub">Zeke drafts. You confirm every name and price.</p>
        <div className="flex flex-wrap gap-2">
          <PillButton disabled>
            <Camera size={18} weight="fill" />
            Take a photo
          </PillButton>
          <PillButton disabled variant="secondary">
            <Plus size={18} weight="bold" />
            Add an item
          </PillButton>
        </div>
      </GlassCard>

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
