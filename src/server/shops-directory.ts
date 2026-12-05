import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { menuItems, shops, type MenuItem, type Shop } from "@/server/db/schema";
import { escapeLike, isListed, takesOrders, type ShopListItem, type ShopsResponse } from "@/lib/shops";

// Shops on Splash (spec 5.7c). Lists only shops that have joined: status
// 'approved' or 'live'. Pending shops never appear, demo or not.

const LISTED = ["approved", "live"] as const;
/** The list is capped; the count is always the true count. */
export const LIST_LIMIT = 100;

export async function listShops(opts: { near: string | null }): Promise<ShopsResponse> {
  const db = await getDb();
  const where = and(
    inArray(shops.status, [...LISTED]),
    // `near` matches the shop's town or area; LIKE wildcards are escaped.
    opts.near ? ilike(shops.city, `%${escapeLike(opts.near)}%`) : undefined,
  );

  const [{ total }] = (await db.select({ total: count() }).from(shops).where(where)) as [{ total: number }];
  const rows = await db
    .select()
    .from(shops)
    .where(where)
    // Shops that really joined first, the demo shop after them.
    .orderBy(asc(shops.isDemo), desc(sql`${shops.status} = 'live'`), asc(shops.name))
    .limit(LIST_LIMIT);

  const foods = new Map<string, string[]>();
  if (rows.length > 0) {
    const items = await db
      .select({ shopId: menuItems.shopId, name: menuItems.name })
      .from(menuItems)
      .where(and(inArray(menuItems.shopId, rows.map((r) => r.id)), eq(menuItems.active, true)))
      .orderBy(asc(menuItems.sort));
    for (const it of items) foods.set(it.shopId, [...(foods.get(it.shopId) ?? []), it.name]);
  }

  return {
    shops: rows.map((r) => toListItem(r, foods.get(r.id) ?? [])),
    count: Number(total),
    near: opts.near,
  };
}

function toListItem(r: Shop, foods: string[]): ShopListItem {
  return {
    slug: r.slug,
    name: r.name,
    category: r.category,
    city: r.city,
    isDemo: r.isDemo,
    takesOrders: takesOrders(r),
    foods,
  };
}

export interface ShopPageData {
  shop: ShopListItem;
  menu: Array<Pick<MenuItem, "id" | "name" | "description" | "priceMyrSen" | "icon">>;
}

/** One listed shop and its active menu, or null if it doesn't exist or hasn't joined. */
export async function getListedShop(slug: string): Promise<ShopPageData | null> {
  const db = await getDb();
  const [row] = await db.select().from(shops).where(eq(shops.slug, slug));
  if (!row || !isListed(row.status)) return null;
  return withMenu(row);
}

/** The listed demo shop ("Demo shop by Move Labs"), for examples on the design-only set-up screens. */
export async function getDemoShop(): Promise<ShopPageData | null> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(shops)
    .where(and(eq(shops.isDemo, true), inArray(shops.status, [...LISTED])))
    .orderBy(asc(shops.slug))
    .limit(1);
  return row ? withMenu(row) : null;
}

async function withMenu(row: Shop): Promise<ShopPageData> {
  const db = await getDb();
  const menu = await db
    .select({ id: menuItems.id, name: menuItems.name, description: menuItems.description, priceMyrSen: menuItems.priceMyrSen, icon: menuItems.icon })
    .from(menuItems)
    .where(and(eq(menuItems.shopId, row.id), eq(menuItems.active, true)))
    .orderBy(asc(menuItems.sort));
  return { shop: toListItem(row, menu.map((m) => m.name)), menu };
}
