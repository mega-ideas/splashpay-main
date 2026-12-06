import { CreditCard } from "@phosphor-icons/react/dist/ssr";
import { RiseIn } from "@/components/glass/rise";
import { ComingSoon } from "@/components/shell/coming-soon";
import { TabHeader } from "@/components/shell/tab-header";

export const metadata = { title: "Card" };

export default function Page() {
  return (
    <RiseIn className="flex flex-col gap-4">
      <TabHeader title="Card" />
      <div data-rise>
        <ComingSoon tone="ink" icon={<CreditCard size={28} weight="bold" />} title="Splashz Card is coming soon" body="Issued by a licensed partner. Card money sits with the issuer, not in your Splashz wallet." />
      </div>
    </RiseIn>
  );
}
