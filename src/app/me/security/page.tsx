import { SubPage } from "@/components/shell/sub-page";
import { SecurityScreen } from "@/components/screens/security";

export const metadata = { title: "Security" };

export default function Page() {
  return (
    <SubPage title="Security" back="/me">
      <SecurityScreen />
    </SubPage>
  );
}
