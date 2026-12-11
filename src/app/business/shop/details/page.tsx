import type { Metadata } from "next";
import { SetupFrame } from "@/components/business/setup-frame";
import { OwnerSession } from "@/components/business/owner-session";
import { DetailsForm, StepNext } from "@/components/business/forms";

export const metadata: Metadata = { title: "Shop details" };

// The shop's name, type, area, optional SSM number and the wallet takings go
// to. Sent for review when the owner continues: that creates the application,
// and they can keep building the menu while it waits. No personal ID is asked.

export default function ShopDetailsPage() {
  return (
    <SetupFrame slug="details" nextLabel="Continue to verification" next={<StepNext step="details" href="/business/shop/verify" label="Continue to verification" />}>
      <OwnerSession>
        <DetailsForm />
      </OwnerSession>
    </SetupFrame>
  );
}
