import { PaperPlaneTilt } from "@phosphor-icons/react/dist/ssr";
import { SubPage } from "@/components/shell/sub-page";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata = { title: "Send" };

export default function Page() {
  return (
    <SubPage title="Send" back="/">
      <div data-rise>
        <ComingSoon tone="blue" icon={<PaperPlaneTilt size={28} weight="bold" />} title="Sending to @handles is coming soon" body="You'll pay another Splash user by their @handle, free, with a receipt on both sides." />
      </div>
    </SubPage>
  );
}
