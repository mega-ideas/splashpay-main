import { SubPage } from "@/components/shell/sub-page";
import { LocalQrSoon } from "@/components/scan/local-qr-soon";

export const metadata = { title: "DuitNow" };

export default function DuitNowPage() {
  return (
    <SubPage title="DuitNow" back="/scan">
      <LocalQrSoon network="duitnow" />
    </SubPage>
  );
}
