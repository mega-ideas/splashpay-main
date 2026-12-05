import { SubPage } from "@/components/shell/sub-page";
import { AssetsScreen } from "@/components/screens/assets";

export const metadata = { title: "Assets" };

export default function Page() {
  return (
    <SubPage title="Assets" back="/">
      <AssetsScreen />
    </SubPage>
  );
}
