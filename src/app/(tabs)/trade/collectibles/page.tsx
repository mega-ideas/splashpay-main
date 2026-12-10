import { notFound } from "next/navigation";
import { Cards } from "@/components/icons";
import { RiseIn } from "@/components/glass/rise";
import { ComingSoon } from "@/components/shell/coming-soon";
import { TabHeader } from "@/components/shell/tab-header";
import { featureOn } from "@/server/flags";

export const metadata = { title: "Collectibles" };

/** Collectible trading cards (instead of predictions). Not built yet, so it says so. */
export default function Page() {
  // Round 1: nothing is for sale, so the route is a 404 until COLLECT_ENABLED.
  if (!featureOn("collect")) notFound();
  return (
    <RiseIn className="flex flex-col gap-4">
      <TabHeader title="Collect" />
      <ComingSoon
        tone="pink"
        icon={<Cards size={30} weight="fill" />}
        title="Collectible trading cards"
        body="Buy graded trading cards as tokens you own, paid in USDC, with the real card kept in a vault. Nothing is for sale in Splashz yet."
      />
    </RiseIn>
  );
}
