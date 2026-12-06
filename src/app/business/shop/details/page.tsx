import type { Metadata } from "next";
import { Bank } from "@phosphor-icons/react/dist/ssr";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { SetupFrame } from "@/components/business/setup-frame";
import { OwnerSession } from "@/components/business/owner-session";
import { DetailsForm, StepNext } from "@/components/business/forms";
import { Chip } from "@/components/shops/shop-bits";

export const metadata: Metadata = { title: "Shop details" };

// The shop's name, type, area, optional SSM number and the wallet takings go
// to. Sent for review when the owner continues: that creates the application,
// and they can keep building the menu while it waits. No personal ID is asked.

export default function ShopDetailsPage() {
  return (
    <SetupFrame slug="details" nextLabel="Continue to verification" next={<StepNext step="details" href="/business/shop/verify" label="Continue to verification" />}>
      <OwnerSession>
        <DetailsForm />
      </OwnerSession>

      <GlassCard className="flex items-center gap-3 p-4">
        <Orb tone="ink" size="md">
          <Bank size={20} weight="fill" />
        </Orb>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">Business bank account</span>
          <span className="block text-[13px] text-sub">For cash-out to RM</span>
        </span>
        <Chip tone="gold">Coming soon</Chip>
      </GlassCard>
    </SetupFrame>
  );
}
