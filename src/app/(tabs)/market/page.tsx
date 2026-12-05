import { MarketScreen } from "@/components/market/market-screen";
import { parseCoinFilter, parseSegment, parseVs } from "@/lib/market";
import { shariahEnabled } from "@/server/market";

export const metadata = { title: "Market" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  return (
    <MarketScreen
      initialSegment={parseSegment(q.segment)}
      initialVs={parseVs(q.vs)}
      initialFilter={parseCoinFilter(q.filter)}
      shariahEnabled={shariahEnabled()}
    />
  );
}
