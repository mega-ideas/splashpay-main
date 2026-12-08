import { RiseIn } from "@/components/glass/rise";
import { TabHeader } from "@/components/shell/tab-header";
import { AssetsScreen } from "@/components/screens/assets";

export const metadata = { title: "Assets" };

/** A tab in Pay mode: everything in the wallet, and each asset's activity. */
export default function Page() {
  return (
    <RiseIn className="flex flex-col gap-4">
      <TabHeader title="Assets" />
      <AssetsScreen />
    </RiseIn>
  );
}
