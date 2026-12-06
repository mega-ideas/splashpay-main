import type { Metadata } from "next";
import { SetupFrame } from "@/components/business/setup-frame";
import { OwnerSession } from "@/components/business/owner-session";
import { ApplicationStatus } from "@/components/business/application-status";
import { publicConfig } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your shop" };

// Where the owner sees their application: Waiting for approval, Approved, or
// Live with their own table codes.

export default function ShopReadyPage() {
  return (
    <SetupFrame slug="ready" nextLabel="Done">
      <OwnerSession>
        <ApplicationStatus appUrl={publicConfig.appUrl} />
      </OwnerSession>
      <p data-rise className="px-1 text-center text-[13px] text-sub">
        Splashz never holds your money. Shops are paid straight to their own wallet.
      </p>
    </SetupFrame>
  );
}
