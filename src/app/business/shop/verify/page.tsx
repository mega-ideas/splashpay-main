import type { Metadata } from "next";
import { SetupFrame } from "@/components/business/setup-frame";
import { VerifyReview } from "@/components/business/application-status";

export const metadata: Metadata = { title: "Verify your business" };

// Splash collects no ID: no documents, MyKad, passport or selfie are taken
// here. The only check that runs today is a Splash admin's review of the
// details the owner sent on step 1; this screen shows where it stands (In
// review, Approved, Live, or Not approved with the reason). The rest is
// coming soon.

export default function ShopVerifyPage() {
  return (
    <SetupFrame slug="verify" nextLabel="Build your menu">
      <VerifyReview />
      <p data-rise className="px-1 text-[14px] text-sub">
        Nothing is uploaded on this screen, and Splashz doesn&apos;t ask for any personal ID.
      </p>
    </SetupFrame>
  );
}
