import { SubPage } from "@/components/shell/sub-page";
import { HistoryScreen } from "@/components/screens/history";

export const metadata = { title: "History" };

/**
 * Every payment in one list. Outside the (tabs) group on purpose: SubPage
 * renders its own <main>, and the tab layout renders another one.
 */
export default function Page() {
  return (
    <SubPage title="History" back="/">
      <HistoryScreen />
    </SubPage>
  );
}
