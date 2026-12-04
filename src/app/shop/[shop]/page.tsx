import { notFound } from "next/navigation";
import { getShopBySlug } from "@/server/orders";
import { TakingsScreen } from "@/components/screens/takings";
import { publicConfig } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata = { title: "Orders and takings" };

export default async function ShopOwnerPage({ params }: { params: Promise<{ shop: string }> }) {
  const { shop: slug } = await params;
  const found = await getShopBySlug(slug);
  if (!found) notFound();
  const { shop } = found;
  return (
    <TakingsScreen
      shop={{ slug: shop.slug, name: shop.name, isDemo: shop.isDemo, wallet: shop.walletAddress }}
      openToAll={shop.isDemo && publicConfig.judgeMode}
    />
  );
}
