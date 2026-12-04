import { Bank } from "@phosphor-icons/react/dist/ssr";
import { SubPage } from "@/components/shell/sub-page";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata = { title: "Cash out" };

export default function Page() {
  return (
    <SubPage title="Cash out" back="/">
      <div data-rise>
        <ComingSoon tone="violet" icon={<Bank size={28} weight="bold" />} title="Cash out to your own Hata or BLOX account is coming soon" body="You'll save your own exchange deposit address once, then cash out in one tap. Splash never holds your money." />
      </div>
    </SubPage>
  );
}
