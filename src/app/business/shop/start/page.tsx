import type { Metadata } from "next";
import { ArrowsClockwise, ClipboardText, Coins, Lightning, Plant } from "@phosphor-icons/react/dist/ssr";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { SetupFrame } from "@/components/business/setup-frame";
import { SETUP_STEPS, SPLASH_FEE_BPS } from "@/lib/shops";

export const metadata: Metadata = { title: "Set up your shop" };

const WHY: Array<{ tone: OrbTone; Icon: typeof Coins; title: string; body: string }> = [
  { tone: "teal", Icon: ClipboardText, title: "The order comes with the payment", body: "Items and table number, no mix-ups" },
  { tone: "gold", Icon: Lightning, title: "Money in your own wallet in seconds", body: "Only you hold the key" },
  { tone: "green", Icon: Plant, title: "Move takings to Earn", body: "One tap at closing" },
  // Only while Splash's cut really is zero: every shop is registered with SPLASH_FEE_BPS and every intent carries a zero fee.
  SPLASH_FEE_BPS === 0
    ? { tone: "blue", Icon: ArrowsClockwise, title: "No Splash payment fees", body: "Network fees paid by Splash" }
    : { tone: "blue", Icon: ArrowsClockwise, title: "Network fees paid by Splash", body: "Your customers pay in the app" },
];

export default function ShopStartPage() {
  return (
    <SetupFrame slug="start" nextLabel="Start">
      <GlassCard className="p-5">
        <h2 className="text-[20px] font-bold leading-tight">Get paid by Splash Pay customers</h2>
        <p className="mt-1 text-[15px] text-sub">Your menu on every table. Customers scan, order and pay in the app.</p>
      </GlassCard>

      <ul data-rise className="glass flex flex-col divide-y divide-line">
        {WHY.map(({ tone, Icon, title, body }) => (
          <li key={title} className="flex items-center gap-3 px-4 py-3">
            <Orb tone={tone} size="md">
              <Icon size={20} weight="fill" />
            </Orb>
            <span>
              <span className="block text-[15px] font-semibold">{title}</span>
              <span className="block text-[13px] text-sub">{body}</span>
            </span>
          </li>
        ))}
      </ul>

      <GlassCard className="p-5">
        <h2 className="text-[16px] font-bold">About 10 minutes</h2>
        <ol className="mt-2 flex flex-col gap-1.5 text-[15px]">
          {SETUP_STEPS.filter((s) => s.step).map((s) => (
            <li key={s.slug} className="flex items-center gap-2">
              <span className="orb orb-ink h-7 w-7 text-[13px] font-bold" aria-hidden="true">
                {s.step}
              </span>
              {s.title}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[13px] text-sub">For businesses registered in Malaysia.</p>
      </GlassCard>
    </SetupFrame>
  );
}
