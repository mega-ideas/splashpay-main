import { SubPage } from "@/components/shell/sub-page";
import { ExploreScreen } from "@/components/grow/explore";

export const metadata = { title: "Explore vaults" };

export default function Page() {
  return (
    <SubPage title="Explore vaults" back="/grow">
      <ExploreScreen />
    </SubPage>
  );
}
