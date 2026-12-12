import { TradeHome } from "@/components/trade/trade-home";
import { featureOn } from "@/server/flags";

export const metadata = { title: "Trade" };

export default function Page() {
  return <TradeHome perps={featureOn("perps")} collect={featureOn("collect")} concepts={featureOn("concepts")} />;
}
