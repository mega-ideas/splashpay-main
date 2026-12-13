import { PerpsScreen } from "@/components/trade/perps-screen";
import { TradeHome } from "@/components/trade/trade-home";
import { featureOn } from "@/server/flags";

export const metadata = { title: "Trade" };

export default function Page() {
  // With PERPS_ENABLED, Trade's first tab is Perpetual itself. The old Trade
  // home was a lobby whose two doors went to Spot (which is the Markets tab)
  // and to Perpetual, so it cost a tap and gave nothing. With the flag off it
  // is unchanged: round 1 ships no perps at all.
  if (featureOn("perps")) return <PerpsScreen />;
  return <TradeHome perps={false} collect={featureOn("collect")} concepts={featureOn("concepts")} />;
}
