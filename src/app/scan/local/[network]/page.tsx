import { notFound } from "next/navigation";
import { SubPage } from "@/components/shell/sub-page";
import { LocalQrSoon } from "@/components/scan/local-qr-soon";
import { LOCAL_QR_INFO, LOCAL_QR_NETWORKS, parseLocalQrNetwork } from "@/lib/qr";

// DuitNow keeps its own route (/scan/duitnow); the rest of the region's bank QRs land here.
export const dynamicParams = false;

export function generateStaticParams() {
  return LOCAL_QR_NETWORKS.filter((n) => n !== "duitnow").map((network) => ({ network }));
}

export async function generateMetadata({ params }: { params: Promise<{ network: string }> }) {
  const n = parseLocalQrNetwork((await params).network);
  return { title: n ? LOCAL_QR_INFO[n].name : "Bank QR" };
}

export default async function LocalQrPage({ params }: { params: Promise<{ network: string }> }) {
  const network = parseLocalQrNetwork((await params).network);
  if (!network || network === "duitnow") notFound();
  return (
    <SubPage title={LOCAL_QR_INFO[network].name} back="/scan">
      <LocalQrSoon network={network} />
    </SubPage>
  );
}
