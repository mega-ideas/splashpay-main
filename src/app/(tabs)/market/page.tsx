import { MarketScreen } from "@/components/market/market-screen";
import { parseCoinFilter, parseSegment, parseVs } from "@/lib/market";
import { shariahEnabled } from "@/server/market";
import { featureOn } from "@/server/flags";

export const metadata = { title: "Market" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const stocks = featureOn("stocks");
  const segment = parseSegment(q.segment);
  return (
    <MarketScreen
      // With Stocks off, an old ?segment=stocks link opens Coins.
      initialSegment={segment === "stocks" && !stocks ? "top" : segment}
      initialVs={parseVs(q.vs)}
      initialFilter={parseCoinFilter(q.filter)}
      shariahEnabled={shariahEnabled()}
      stocksEnabled={stocks}
      perpsEnabled={featureOn("perps")}
    />
  );
}
