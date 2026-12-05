import { SubPage } from "@/components/shell/sub-page";
import { CashOutScreen } from "@/components/screens/cash-out";

export const metadata = { title: "Cash out" };

export default function Page() {
  return (
    <SubPage title="Cash out" back="/">
      <CashOutScreen />
    </SubPage>
  );
}
