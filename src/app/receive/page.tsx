import { SubPage } from "@/components/shell/sub-page";
import { ReceiveScreen } from "@/components/screens/receive";

export const metadata = { title: "Receive" };

export default function Page() {
  return (
    <SubPage title="Receive">
      <ReceiveScreen />
    </SubPage>
  );
}
