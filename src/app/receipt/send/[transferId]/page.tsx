import { notFound } from "next/navigation";
import { getTransfer, publicReceipt } from "@/server/send-receipt";
import { SendReceiptScreen } from "@/components/send/send-receipt-screen";
import { isTransferId } from "@/lib/transfers/receipt";

export const dynamic = "force-dynamic";
export const metadata = { title: "Receipt" };

// A lasting receipt for a person-to-person send. Rendered with on-chain facts
// only; handles load in the browser for the sender or receiver.
export default async function Page({ params }: { params: Promise<{ transferId: string }> }) {
  const { transferId } = await params;
  if (!isTransferId(transferId)) notFound();
  const t = await getTransfer(transferId);
  if (!t) notFound();
  return <SendReceiptScreen receipt={publicReceipt(t)} />;
}
