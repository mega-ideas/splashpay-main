import type { Metadata } from "next";
import { Bank, Wallet } from "@phosphor-icons/react/dist/ssr";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PreviewField, SetupFrame } from "@/components/business/setup-frame";
import { Chip } from "@/components/shops/shop-bits";
import { SHOP_CATEGORIES, categoryLabel } from "@/lib/shops";

export const metadata: Metadata = { title: "Shop details" };

// Design only: every field is disabled and nothing is submitted.

export default function ShopDetailsPage() {
  return (
    <SetupFrame slug="details" nextLabel="Continue to verification">
      <GlassCard className="flex flex-col gap-4 p-5">
        <PreviewField label="Shop name" placeholder="Your shop's name" />
        <div role="radiogroup" aria-label="Type" aria-disabled="true" className="flex flex-col gap-1.5">
          <span className="px-1 text-[14px] font-semibold">Type</span>
          <div className="flex flex-wrap gap-2">
            {SHOP_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={false}
                disabled
                className="btn-secondary min-h-11 rounded-full px-4 text-[14px] font-semibold disabled:cursor-not-allowed disabled:opacity-60"
              >
                {categoryLabel(c)}
              </button>
            ))}
          </div>
        </div>
        <PreviewField label="Address" placeholder="Street, area, town" />
        <PreviewField label="SSM registration number" placeholder="e.g. 202401012345" hint="Checked by a Splash admin before your shop is listed." />
      </GlassCard>

      <GlassCard className="flex items-center gap-3 p-4">
        <Orb tone="teal" size="md">
          <Wallet size={20} weight="fill" />
        </Orb>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">Shop wallet created for you</span>
          <span className="block text-[13px] text-sub">On Solana · only you hold the key · Splash never holds your money</span>
        </span>
      </GlassCard>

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
