import { Coins } from "@/components/icons";
import { SubPage } from "@/components/shell/sub-page";
import { ComingSoon } from "@/components/shell/coming-soon";
import { StakeScreen } from "@/components/grow/stake-flow";
import { publicConfig } from "@/lib/config";

export const metadata = { title: "Stake SOL" };

// Stake SOL as JupSOL (spec 5.5a, D50), behind NEXT_PUBLIC_STAKE_SOL_ENABLED.
export default function Page() {
  return (
    <SubPage title="Stake SOL" back="/grow">
      {publicConfig.stakeSol ? (
        <StakeScreen />
      ) : (
        <div data-rise>
          <ComingSoon tone="teal" icon={<Coins size={28} weight="fill" />} title="Stake SOL" body="Earn on SOL as JupSOL, swapped on Jupiter in your own wallet." />
        </div>
      )}
    </SubPage>
  );
}
