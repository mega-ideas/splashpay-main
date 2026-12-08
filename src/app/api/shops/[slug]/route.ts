import { getShopBySlug } from "@/server/orders";
import { opensMenu } from "@/server/shop-status";
import { handle, json } from "@/server/http";

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await ctx.params;
    const found = await getShopBySlug(slug);
    if (!found || !opensMenu(found.shop)) return json({ error: "Shop not found." }, { status: 404 });
    const { shop, menu } = found;
    return json({
      slug: shop.slug,
      name: shop.name,
      city: shop.city,
      isDemo: shop.isDemo,
      live: shop.status === "live" && Boolean(shop.walletAddress),
      menu: menu.filter((m) => m.active).map((m) => ({ id: m.id, name: m.name, description: m.description, priceMyrSen: m.priceMyrSen, icon: m.icon, category: m.category })),
    });
  } catch (e) {
    return handle(e);
  }
}
