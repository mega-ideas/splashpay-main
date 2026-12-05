import { SubPage } from "@/components/shell/sub-page";
import { RecipientsScreen } from "@/components/screens/recipients";

export const metadata = { title: "Recipients" };

export default function Page() {
  return (
    <SubPage title="Recipients" back="/">
      <RecipientsScreen />
    </SubPage>
  );
}
