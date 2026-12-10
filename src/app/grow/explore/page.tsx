import { SubPage } from "@/components/shell/sub-page";
import { ExploreScreen } from "@/components/grow/explore";

export const metadata = { title: "Explore Earn" };

export default function Page() {
  return (
    <SubPage title="Explore Earn" back="/grow">
      <ExploreScreen />
    </SubPage>
  );
}
