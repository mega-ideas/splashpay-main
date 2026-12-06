import type { Metadata } from "next";
import { SetupFrame } from "@/components/business/setup-frame";
import { OwnerSession } from "@/components/business/owner-session";
import { DraftTableCodes, StepNext, TablesNote } from "@/components/business/forms";
import { getDemoShop } from "@/server/shops-directory";
import { publicConfig } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Table QR codes" };

// The last step: how many tables, the codes (the owner's own once they've
// sent their details), and a print sheet. "Finish" saves anything still on
// this phone and opens Your shop. The count stays on this phone; codes are
// links, so any table number works.

export default async function ShopTablesPage() {
  const demo = await getDemoShop().catch(() => null);
  return (
    <SetupFrame slug="tables" nextLabel="Finish" next={<StepNext step="tables" href="/business/shop/ready" label="Finish" />}>
      <DraftTableCodes appUrl={publicConfig.appUrl} demo={demo && demo.shop.isDemo ? { slug: demo.shop.slug } : null} />
      <OwnerSession>
        <TablesNote />
      </OwnerSession>
    </SetupFrame>
  );
}
