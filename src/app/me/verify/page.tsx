import { Camera, Check, Clock, IdentificationCard, LockSimple, SealCheck, UserCircle } from "@phosphor-icons/react/dist/ssr";
import { SubPage } from "@/components/shell/sub-page";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { SoonChip } from "@/components/grow/bits";
import { ringgitShort } from "@/components/me/profile";
import { JUDGING_DAILY_CAP_SEN, UNVERIFIED_DAILY_CAP_SEN } from "@/lib/limits";
import { publicConfig } from "@/lib/config";

export const metadata = { title: "Verify once" };

// Spec 5.7b: design only for the hackathon. KYC_ENABLED is false (spec 8) and
// there is no verification flow in this build, so Start stays disabled and
// this screen has no inputs: Splash collects no ID data.
const KYC_ENABLED = false;

const NEEDS = [
  { Icon: IdentificationCard, title: "MyKad or passport", hint: "A photo of the front and back" },
  { Icon: Camera, title: "A quick selfie", hint: "To match your face to the ID" },
  { Icon: Clock, title: "About 2 minutes", hint: "Then pay bank QRs, use the card and cash out to your own bank" },
];

// Stablecoins stay open to everyone; anything that touches the banking system
// (bank QRs, the card, bank cash-out) needs the check. Buying with a debit
// card is checked by the card provider itself.
const NO_ID = ["Send USDC and MYRC to anyone", "Pay shops on Splashz Menus", "Add money from a wallet or exchange", "Earn"];
const WITH_ID = ["Pay bank QRs: DuitNow, QRIS, PromptPay, QR Ph, PayNow, VietQR", "The Splashz Card", "Cash out to a bank"];

export default function Page() {
  const cap = ringgitShort(UNVERIFIED_DAILY_CAP_SEN);
  const judging = publicConfig.cluster === "mainnet-beta";

  return (
    <SubPage title="Verify once" back="/me" action={<SoonChip />}>
      <GlassCard strong className="p-5">
        <p className="text-[16px]">Opening Splashz needs no ID, and neither does sending stablecoins. You verify once, the first time your money moves through a bank: a bank QR, the card or a bank cash-out.</p>
        <dl className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-2xl p-3" style={{ background: "var(--surface)" }}>
            <dt className="flex items-center gap-1.5 text-[13px] font-semibold text-sub">
              <UserCircle size={16} weight="fill" aria-hidden="true" /> Without ID
            </dt>
            <dd className="mt-1 text-[17px] font-bold">Up to {cap} a day</dd>
            <dd className="mt-0.5 text-[13px] text-sub">Send, Splashz Menus shops, Earn</dd>
          </div>
          <div className="rounded-2xl p-3" style={{ background: "var(--surface)" }}>
            <dt className="flex items-center gap-1.5 text-[13px] font-semibold text-sub">
              <SealCheck size={16} weight="fill" aria-hidden="true" /> Verified
            </dt>
            <dd className="mt-1 text-[17px] font-bold">Higher limits</dd>
            <dd className="mt-0.5 text-[13px] text-sub">Plus bank QRs, the card and cash-out to your bank</dd>
          </div>
        </dl>
        <p className="mt-3 text-[13px] text-sub">
          Everyone is unverified today, so the {cap} daily limit applies to everyone. Over it, a payment is stopped before you sign.
          {judging ? ` While judging runs on mainnet, a lower limit of ${ringgitShort(JUDGING_DAILY_CAP_SEN)} a day applies.` : ""}
        </p>
      </GlassCard>

      <GlassCard className="grid grid-cols-1 gap-3 p-4">
        {[
          { title: "No ID needed", items: NO_ID },
          { title: "After you verify once", items: WITH_ID },
        ].map((g) => (
          <section key={g.title} aria-label={g.title}>
            <h2 className="text-[14px] font-bold">{g.title}</h2>
            <ul className="mt-1.5 flex flex-col gap-1">
              {g.items.map((it) => (
                <li key={it} className="flex items-start gap-2 text-[14px]">
                  <Check size={16} weight="bold" className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />
                  {it}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </GlassCard>

      <h2 data-rise className="px-1 text-[16px] font-bold">
        What you&apos;ll need, when it opens
      </h2>
      <GlassCard className="px-4 py-1">
        <ul>
          {NEEDS.map(({ Icon, title, hint }, i) => (
            <li key={title} className={i > 0 ? "flex min-h-16 items-center gap-3 border-t border-line py-3" : "flex min-h-16 items-center gap-3 py-3"}>
              <Orb tone="blue" size="md">
                <Icon size={20} weight="fill" />
              </Orb>
              <span className="flex-1">
                <span className="block text-[16px] font-semibold">{title}</span>
                <span className="block text-[13px] text-sub">{hint}</span>
              </span>
            </li>
          ))}
        </ul>
      </GlassCard>

      <GlassCard className="flex items-start gap-3 p-4">
        <LockSimple size={20} weight="fill" className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />
        <p className="text-[14px]">
          When it opens, your details go straight to our licensed payments partner, who checks them. Splashz won&apos;t keep copies of your ID. Nothing is collected on this
          screen today.
        </p>
      </GlassCard>

      <div data-rise className="flex flex-col items-center gap-2">
        <PillButton size="lg" disabled={!KYC_ENABLED} aria-describedby="verify-when">
          Start · coming soon
        </PillButton>
        <p id="verify-when" className="text-center text-[13px] text-sub">
          Opens with bank QR payments, the card and bank cash-out
        </p>
      </div>
    </SubPage>
  );
}
