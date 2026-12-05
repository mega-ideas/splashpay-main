import { SubPage } from "@/components/shell/sub-page";
import { AddRecipientScreen } from "@/components/screens/add-recipient";

export const metadata = { title: "Add recipient" };

export default function Page() {
  return (
    <SubPage title="Add recipient" back="/recipients">
      <AddRecipientScreen />
    </SubPage>
  );
}
