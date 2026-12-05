import type { Metadata } from "next";
import { FileText, IdentificationCard, SealCheck } from "@phosphor-icons/react/dist/ssr";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { SetupFrame } from "@/components/business/setup-frame";
import { Chip } from "@/components/shops/shop-bits";

export const metadata: Metadata = { title: "Verify your business" };

// Splash collects no ID: no documents, MyKad, passport or selfie are taken
// here. The only check that runs today is a Splash admin's review (the
// optional SSM number is on the details step). The rest is coming soon.

const CHECKS: Array<{ tone: OrbTone; Icon: typeof FileText; title: string; body: string; ready: boolean }> = [
  { tone: "green", Icon: SealCheck, title: "Splash review", body: "A Splash admin checks your shop, usually within 1 working day", ready: true },
  { tone: "blue", Icon: FileText, title: "Business documents", body: "Your SSM certificate", ready: false },
  { tone: "violet", Icon: IdentificationCard, title: "Owner identity", body: "Checked by a licensed verification partner", ready: false },
];

export default function ShopVerifyPage() {
  return (
    <SetupFrame slug="verify" nextLabel="Build your menu">
      <GlassCard className="p-5">
        <h2 className="text-[20px] font-bold leading-tight">Splash checks every shop</h2>
        <p className="mt-1 text-[15px] text-sub">A Splash admin approves every shop before it appears in Shops on Splash.</p>
      </GlassCard>

      <ul data-rise aria-label="Checks" className="glass flex flex-col divide-y divide-line">
        {CHECKS.map(({ tone, Icon, title, body, ready }) => (
          <li key={title} className="flex items-center gap-3 px-4 py-3">
            <Orb tone={tone} size="md">
              <Icon size={20} weight="fill" />
            </Orb>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">{title}</span>
              <span className="block text-[13px] text-sub">{body}</span>
            </span>
            {ready ? <Chip tone="teal">In place</Chip> : <Chip tone="gold">Coming soon</Chip>}
          </li>
        ))}
      </ul>

      <p data-rise className="px-1 text-[14px] text-sub">
        Nothing is uploaded on this screen, and Splash doesn&apos;t ask for any personal ID.
      </p>
    </SetupFrame>
  );
}
