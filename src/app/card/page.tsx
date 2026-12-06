import { CreditCard } from "@phosphor-icons/react/dist/ssr";
import { SubPage } from "@/components/shell/sub-page";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata = { title: "Splashz Card" };

export default function Page() {
  return (
    <SubPage title="Splashz Card" back="/">
      <div data-rise>
        <ComingSoon tone="ink" icon={<CreditCard size={28} weight="bold" />} title="Splashz Card is coming soon" body="Issued by a licensed partner. Card money sits with the issuer, not in your Splashz wallet." />
      </div>
    </SubPage>
  );
}
