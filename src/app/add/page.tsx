import { SubPage } from "@/components/shell/sub-page";
import { AddMoney } from "@/components/screens/add-money";

export const metadata = { title: "Add money" };

export default function Page() {
  return (
    <SubPage title="Add money" back="/">
      <AddMoney />
    </SubPage>
  );
}
