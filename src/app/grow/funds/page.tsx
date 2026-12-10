import { notFound } from "next/navigation";
import { Bell, Bank, CurrencyBtc, CurrencyDollar, Info, Scales } from "@/components/icons";
import { SubPage } from "@/components/shell/sub-page";
import { ComingSoon } from "@/components/shell/coming-soon";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { SoonChip } from "@/components/grow/bits";
import { EARN_RISK } from "@/lib/yields";
import { featureOn } from "@/server/flags";

export const metadata = { title: "Shariah funds" };

// Spec P2: design only. No fund is open, nothing can be bought, and no fund
// manager is named (copy rule: "Licensed fund manager").
const FUNDS: Array<{ name: string; tone: OrbTone; Icon: typeof Bank }> = [
  { name: "Shariah Bitcoin fund", tone: "gold", Icon: CurrencyBtc },
  { name: "Shariah US dollar fund", tone: "green", Icon: CurrencyDollar },
  { name: "Shariah ringgit income fund", tone: "blue", Icon: Bank },
];

export default function Page() {
  // Round 1: no fund is open, so the page is a 404 until FUNDS_ENABLED.
  if (!featureOn("funds")) notFound();
  return (
    <SubPage title="Shariah funds" back="/grow">
      <div data-rise>
        <ComingSoon
          tone="teal"
          icon={<Scales size={28} weight="fill" />}
          title="Shariah funds"
          body="Bitcoin, US dollar and ringgit funds from a licensed fund manager. Not open yet, and nothing here can be bought."
        />
      </div>

      <GlassCard className="px-4 py-1">
        <ul aria-label="Planned funds">
          {FUNDS.map(({ name, tone, Icon }, i) => (
            <li key={name} className={i > 0 ? "flex min-h-16 items-center gap-3 border-t border-line py-3" : "flex min-h-16 items-center gap-3 py-3"}>
              <Orb tone={tone} size="md">
                <Icon size={20} weight="fill" />
              </Orb>
              <span className="flex-1">
                <span className="block text-[16px] font-bold">{name}</span>
                <span className="block text-[13px] text-sub">Licensed fund manager</span>
              </span>
              <SoonChip label="Soon" />
            </li>
          ))}
        </ul>
      </GlassCard>

      <GlassCard className="flex items-center gap-3 p-4" aria-disabled="true">
        <Orb tone="violet" size="md">
          <Bell size={20} weight="fill" />
        </Orb>
        <span className="flex-1">
          <span className="block text-[16px] font-bold">Tell me when they open</span>
          <span className="block text-[13px] text-sub">Alerts aren&apos;t built yet</span>
        </span>
        <SoonChip />
      </GlassCard>

      <GlassCard className="flex items-start gap-3 p-4">
        <Info size={20} weight="fill" className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />
        <p className="text-[14px]">Each fund will show its fund manager, Shariah adviser, fees and risks before you can invest.</p>
      </GlassCard>

      <p data-rise className="px-1 text-[12px] leading-relaxed text-sub">
        Earn on Jupiter Lend is not one of these funds. {EARN_RISK}
      </p>
    </SubPage>
  );
}
