import { Plus } from "@phosphor-icons/react/dist/ssr";
import { SubPage } from "@/components/shell/sub-page";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata = { title: "Add money" };

export default function Page() {
  return (
    <SubPage title="Add money" back="/">
      <div data-rise>
        <ComingSoon tone="gold" icon={<Plus size={28} weight="bold" />} title="Add money is coming soon" body="For now, use Receive: send USDC on Solana to your own address. Card and Apple Pay top-ups will come later." />
      </div>
    </SubPage>
  );
}
