import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getShopBySlug } from "@/server/orders";
import { opensMenu } from "@/server/shop-status";
import { MenuScreen } from "@/components/screens/menu";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ shop: string }> }): Promise<Metadata> {
  const { shop } = await params;
  const found = await getShopBySlug(shop).catch(() => null);
  return { title: found && opensMenu(found.shop) ? `${found.shop.name} menu` : "Menu" };
}

export default async function MenuPage({ params }: { params: Promise<{ shop: string; table: string }> }) {
  const { shop: slug, table } = await params;
  // A table number or code, or "takeaway" (/m/<shop>/t/takeaway).
  if (!/^[A-Za-z0-9-]{1,8}$/.test(table)) notFound();
  const found = await getShopBySlug(slug);
  if (!found || !opensMenu(found.shop)) notFound();
  const { shop, menu } = found;
  return (
    <MenuScreen
      table={table}
      shop={{
        slug: shop.slug,
        name: shop.name,
        city: shop.city ?? "",
        isDemo: shop.isDemo,
        live: shop.status === "live" && Boolean(shop.walletAddress),
      }}
      menu={menu
        .filter((m) => m.active)
        .map((m) => ({ id: m.id, name: m.name, description: m.description, priceMyrSen: m.priceMyrSen, icon: m.icon, category: m.category }))}
    />
  );
}
