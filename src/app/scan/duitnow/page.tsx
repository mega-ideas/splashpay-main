import Link from "next/link";
import { QrCode } from "@phosphor-icons/react/dist/ssr";
import { SubPage } from "@/components/shell/sub-page";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata = { title: "DuitNow" };

export default function DuitNowPage() {
  return (
    <SubPage title="DuitNow" back="/scan">
      <div data-rise>
        <ComingSoon
          tone="red"
          icon={<QrCode size={28} weight="bold" />}
          title="Paying DuitNow shops is coming soon"
          body="We'll support DuitNow QR through a licensed payments partner. No payment was made."
        >
          <Link href="/scan" className="btn-secondary press mt-1 inline-flex min-h-11 items-center rounded-full px-5 font-semibold">
            Scan a Splash table QR instead
          </Link>
        </ComingSoon>
      </div>
    </SubPage>
  );
}
