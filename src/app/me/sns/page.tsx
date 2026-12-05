import { ArrowSquareOut, Info, Storefront, Tag, Wallet } from "@phosphor-icons/react/dist/ssr";
import { SubPage } from "@/components/shell/sub-page";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { SoonChip } from "@/components/grow/bits";

export const metadata = { title: ".sns name" };

/** The Solana Name Service's own site. Splash links out; it sells nothing. */
const SNS_URL = "https://www.sns.id/";

const POINTS = [
  { Icon: Tag, text: "A .sns name is a readable name, like yourname.sns, that points to a Solana wallet address." },
  { Icon: Storefront, text: "Names are sold on sns.id, an outside site. Splash Pay doesn't sell names and takes no part in the purchase." },
  { Icon: Wallet, text: "You pay on sns.id with a wallet you connect there. Check the price and the name before you approve anything." },
];

export default function Page() {
  return (
    <SubPage title=".sns name" back="/me">
      <GlassCard strong className="flex flex-col items-start gap-3 p-5">
        <Orb tone="violet" size="lg">
          <Tag size={28} weight="fill" />
        </Orb>
        <h2 className="text-[22px] font-bold leading-tight tracking-tight">Find a .sns name on sns.id</h2>
        <ul className="flex flex-col gap-3">
          {POINTS.map(({ Icon, text }) => (
            <li key={text} className="flex items-start gap-2.5 text-[15px]">
              <Icon size={20} weight="fill" className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <a
          href={SNS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="press btn-primary mt-1 inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full px-6 text-[17px] font-semibold"
        >
          Open sns.id <ArrowSquareOut size={20} weight="bold" aria-hidden="true" />
          <span className="sr-only">(opens a new tab, outside Splash)</span>
        </a>
        <p className="text-[13px] text-sub">Opens in a new tab. You&apos;re leaving Splash Pay.</p>
      </GlassCard>

      <GlassCard className="flex items-start gap-3 p-4">
        <Info size={20} weight="fill" className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />
        <p className="flex-1 text-[14px]">Bought a name? Showing it on your Splash profile is coming soon.</p>
        <SoonChip label="Soon" />
      </GlassCard>
    </SubPage>
  );
}
