import type { Metadata } from "next";
import { SetupFrame } from "@/components/business/setup-frame";
import { TableCodes } from "@/components/business/table-codes";
import { getDemoShop } from "@/server/shops-directory";
import { publicConfig } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Table QR codes" };

export default async function ShopTablesPage() {
  const demo = await getDemoShop().catch(() => null);
  return (
    <SetupFrame slug="tables" nextLabel="Finish">
      <TableCodes appUrl={publicConfig.appUrl} demo={demo && demo.shop.isDemo ? { slug: demo.shop.slug } : null} />
    </SetupFrame>
  );
}
