import type { Metadata } from "next";
import { AdminFrame, AdminGate } from "./_components/admin-gate";
import { AdminList } from "./_components/admin-list";

// Never indexed by search engines.
export const metadata: Metadata = { title: "Admin: shops", robots: { index: false, follow: false } };

export default function AdminHome() {
  return (
    <AdminFrame title="Shops">
      <AdminGate>
        <AdminList />
      </AdminGate>
    </AdminFrame>
  );
}
