import { SubPage } from "@/components/shell/sub-page";
import { YourEarnScreen } from "@/components/grow/your-earn";

export const metadata = { title: "Your Earn" };

export default function Page() {
  return (
    <SubPage title="Your Earn" back="/grow">
      <YourEarnScreen />
    </SubPage>
  );
}
