import { notFound } from "next/navigation";
import { getOrder, toView } from "@/server/orders";
import { ReceiptScreen } from "@/components/screens/receipt";

export const dynamic = "force-dynamic";
export const metadata = { title: "Receipt" };

export default async function ReceiptPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  if (!/^ord_[a-z0-9]{1,40}$/.test(orderId)) notFound();
  const found = await getOrder(orderId);
  if (!found) notFound();
  return <ReceiptScreen initial={toView(found.order, found.shop)} />;
}
