import { Plant } from "@phosphor-icons/react/dist/ssr";
import { RiseIn } from "@/components/glass/rise";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata = { title: "Grow" };

export default function Page() {
  return (
    <RiseIn className="flex flex-col gap-4">
      <h1 data-rise className="pt-2 text-[28px] font-bold tracking-tight">Grow</h1>
      <div data-rise>
        <ComingSoon tone="green" icon={<Plant size={28} weight="bold" />} title="Earn on USDC is coming soon" body="Deposit USDC with Jupiter Lend and withdraw any time. Interest-based, not Shariah. Rates can change and the protocol carries risk." />
      </div>
    </RiseIn>
  );
}
