import type { Metadata } from "next";
import { AdminFrame, AdminGate } from "../../_components/admin-gate";
import { AdminShop } from "../../_components/admin-shop";

// Never indexed by search engines.
export const metadata: Metadata = { title: "Admin: shop", robots: { index: false, follow: false } };

export default async function AdminShopPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AdminFrame title="Shop" back="/admin">
      <AdminGate>
        <AdminShop id={id} />
      </AdminGate>
    </AdminFrame>
  );
}
