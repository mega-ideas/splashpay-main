import { ChartLineUp } from "@phosphor-icons/react/dist/ssr";
import { RiseIn } from "@/components/glass/rise";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata = { title: "Market" };

export default function Page() {
  return (
    <RiseIn className="flex flex-col gap-4">
      <h1 data-rise className="pt-2 text-[28px] font-bold tracking-tight">Market</h1>
      <div data-rise>
        <ComingSoon tone="blue" icon={<ChartLineUp size={28} weight="bold" />} title="Market is coming soon" body="Top coins, Solana and stablecoins, priced by CoinGecko." />
      </div>
    </RiseIn>
  );
}
