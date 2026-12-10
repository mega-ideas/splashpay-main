import { notFound } from "next/navigation";
import { PerpsScreen } from "@/components/trade/perps-screen";
import { featureOn } from "@/server/flags";

export const metadata = { title: "Perpetual" };

export default function Page() {
  // Round 1: a 404 until PERPS_ENABLED. Even then it's market data and a link out; Splashz places no trades.
  if (!featureOn("perps")) notFound();
  return <PerpsScreen />;
}
