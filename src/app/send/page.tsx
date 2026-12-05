import { SubPage } from "@/components/shell/sub-page";
import { SendScreen } from "@/components/screens/send";

export const metadata = { title: "Send" };

export default function Page() {
  return (
    <SubPage title="Send" back="/">
      <SendScreen />
    </SubPage>
  );
}
