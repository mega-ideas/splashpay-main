import { and, eq } from "drizzle-orm";
import type { DB } from "./index";
import { menuItems, shops } from "./schema";

/**
 * The fallback shop: fictional, labelled "Demo shop by Move Labs" on every
 * screen (is_demo). Its settlement wallet comes from DEMO_SHOP_WALLET, an
 * address the deployer owns; without it the shop stays "pending" and the
 * menu says payments aren't set up, instead of pretending.
 */
export const DEMO_SHOP = {
  id: "shop_demo_kopi_corner",
  slug: "kopi-corner",
  name: "Kopi Corner",
  city: "SS2, Petaling Jaya",
  menu: [
    { name: "Kopi O", category: "Drinks", description: "Black coffee, local roast", priceMyrSen: 350, icon: "coffee" },
    { name: "Roti bakar kaya", category: "Toast", description: "Toast, kaya, butter", priceMyrSen: 550, icon: "bread" },
    { name: "Teh tarik", category: "Drinks", description: "Pulled milk tea", priceMyrSen: 400, icon: "coffee" },
    { name: "Kuih lapis", category: "Kuih", description: "Layered steamed cake", priceMyrSen: 200, icon: "cake" },
    { name: "Nasi lemak ayam", category: "Rice", description: "Coconut rice, fried chicken", priceMyrSen: 850, icon: "bowl" },
  ],
} as const;

export async function seedDemoShop(db: DB): Promise<void> {
  const wallet = process.env.DEMO_SHOP_WALLET?.trim() ?? "";
  const existing = await db
    .select({ id: shops.id, walletAddress: shops.walletAddress })
    .from(shops)
    .where(eq(shops.slug, DEMO_SHOP.slug));
  if (existing.length > 0) {
    // The wallet was added to the env after the first run: go live now.
    if (wallet && !existing[0]!.walletAddress) {
      await db.update(shops).set({ walletAddress: wallet, status: "live" }).where(eq(shops.slug, DEMO_SHOP.slug));
    }
    // Menus seeded before categories existed: fill in the demo sections once.
    for (const [i, m] of DEMO_SHOP.menu.entries()) {
      await db
        .update(menuItems)
        .set({ category: m.category })
        .where(and(eq(menuItems.id, `${DEMO_SHOP.id}_item_${i + 1}`), eq(menuItems.category, "")));
    }
    return;
  }
  await db.insert(shops).values({
    id: DEMO_SHOP.id,
    slug: DEMO_SHOP.slug,
    name: DEMO_SHOP.name,
    category: "cafe",
    walletAddress: wallet,
    city: DEMO_SHOP.city,
    status: wallet ? "live" : "pending",
    isDemo: true,
  });
  await db.insert(menuItems).values(
    DEMO_SHOP.menu.map((m, i) => ({
      id: `${DEMO_SHOP.id}_item_${i + 1}`,
      shopId: DEMO_SHOP.id,
      name: m.name,
      description: m.description,
      priceMyrSen: m.priceMyrSen,
      icon: m.icon,
      category: m.category,
      sort: i,
    })),
  );
}
