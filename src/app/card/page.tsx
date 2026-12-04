import { CreditCard } from "@phosphor-icons/react/dist/ssr";
import { SubPage } from "@/components/shell/sub-page";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata = { title: "Splash Card" };

export default function Page() {
  return (
    <SubPage title="Splash Card" back="/">
      <div data-rise>
        <ComingSoon tone="ink" icon={<CreditCard size={28} weight="bold" />} title="Splash Card is coming soon" body="Issued by a licensed partner. Card money sits with the issuer, not in your Splash wallet." />
      </div>
    </SubPage>
  );
}
