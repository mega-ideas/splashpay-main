import "server-only";
import { and, asc, eq, inArray, like, or } from "drizzle-orm";
import { getDb, type DB } from "@/server/db";
import { linkedWallets, menuItems, shops, users, type Shop } from "@/server/db/schema";
import { ApiError } from "@/server/errors";
import { ensureUser } from "@/server/wallet-auth";
import { menuItemId, shopIdFor, takesOrders, type ShopStatus } from "@/lib/shops";
import {
  ownerCanEdit,
  slugifyShopName,
  statusAfterOwnerSave,
  uniqueSlug,
  type Application,
  type MyApplication,
  type MyShopResponse,
  type SettlementOption,
} from "@/lib/shop-applications";

// Business set-up: a signed-in owner applies, a Splash admin approves or
// rejects with a reason (server/admin.ts). The application is a `shops` row
// with status 'pending' and owner_user_id set, created when the owner sends
// their details (step 1); the menu follows on step 3. Nothing is listed or
// paid until an admin approves. A rejected owner fixes it and sends it again.
//
// The settlement wallet must be one the owner has proven: their own Splash
// wallet (the wallet proof on the request) or a wallet they linked by signing
// (linked_wallets, the /add/link flow). A typed-in address is never accepted.
// Splash never holds the money: takings go straight to that wallet.

async function ownerFor(wallet: string) {
  return ensureUser(wallet);
}

/** Wallets this owner may be paid into, own Splash wallet first. */
export async function settlementOptions(wallet: string, userId: string): Promise<SettlementOption[]> {
  const db = await getDb();
  const linked = await db
    .select({ address: linkedWallets.address, kind: linkedWallets.kind })
    .from(linkedWallets)
    .where(eq(linkedWallets.userId, userId))
    .orderBy(asc(linkedWallets.linkedAt));
  return [{ address: wallet, kind: "splash" }, ...linked.filter((l) => l.address !== wallet)];
}

async function applicationOf(userId: string): Promise<Shop | null> {
  const db = await getDb();
  const rows = await db.select().from(shops).where(eq(shops.ownerUserId, userId)).orderBy(asc(shops.slug)).limit(1);
  return rows[0] ?? null;
}

async function view(shop: Shop): Promise<MyApplication> {
  const db = await getDb();
  const menu = await db
    .select({ name: menuItems.name, description: menuItems.description, priceMyrSen: menuItems.priceMyrSen, category: menuItems.category })
    .from(menuItems)
    .where(and(eq(menuItems.shopId, shop.id), eq(menuItems.active, true)))
    .orderBy(asc(menuItems.sort));
  return {
    id: shop.id,
    slug: shop.slug,
    name: shop.name,
    category: shop.category,
    city: shop.city,
    ssmNo: shop.ssmNo,
    status: shop.status as ShopStatus,
    rejectReason: shop.status === "rejected" ? shop.rejectReason : null,
    settlementWallet: shop.walletAddress,
    menu,
    takesOrders: takesOrders(shop),
  };
}

export async function getMyShop(wallet: string): Promise<MyShopResponse> {
  const user = await ownerFor(wallet);
  const [options, shop] = await Promise.all([settlementOptions(wallet, user.id), applicationOf(user.id)]);
  return { wallet, settlementOptions: options, application: shop ? await view(shop) : null };
}

/**
 * Slugs already used that start like `base`. Pass the open transaction: the
 * embedded database has one connection, so a query on `getDb()` inside a
 * transaction waits for that transaction forever.
 */
async function takenSlugs(q: Pick<DB, "select">, base: string): Promise<Set<string>> {
  const rows = await q
    .select({ slug: shops.slug })
    .from(shops)
    .where(or(eq(shops.slug, base), like(shops.slug, `${base.slice(0, 28)}%`)));
  return new Set(rows.map((r) => r.slug));
}

const LOCKED = "Your shop is already approved. Ask Splashz to change its details.";

/**
 * Create the owner's application, or update it while it's pending or after
 * it was rejected (which sends it again: back to pending). Once approved,
 * changes go through a Splash admin. Without `menu`, the saved menu is kept.
 */
export async function submitApplication(wallet: string, input: Application): Promise<MyApplication> {
  const user = await ownerFor(wallet);
  const options = await settlementOptions(wallet, user.id);
  if (!options.some((o) => o.address === input.settlementWallet)) {
    throw new ApiError(400, "Takings can only go to your own Splashz wallet or a wallet you've linked by signing. Link it first.");
  }

  const db = await getDb();
  const existing = await applicationOf(user.id);
  if (existing && !ownerCanEdit(existing.status as ShopStatus)) throw new ApiError(409, LOCKED);
  // Someone else's Splash account can't be your shop's wallet (linking already refuses it; this is belt and braces).
  if (input.settlementWallet !== wallet) {
    const other = await db.select({ id: users.id }).from(users).where(eq(users.walletAddress, input.settlementWallet)).limit(1);
    if (other[0] && other[0].id !== user.id) throw new ApiError(400, "That wallet is another Splashz account.");
  }

  const fields = {
    name: input.name,
    category: input.category,
    city: input.city,
    ssmNo: input.ssmNo,
    walletAddress: input.settlementWallet,
    status: statusAfterOwnerSave((existing?.status as ShopStatus | undefined) ?? null),
  };

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const id = await db.transaction(async (tx) => {
        let shopId: string;
        if (existing) {
          shopId = existing.id;
          const updated = await tx
            .update(shops)
            .set(fields)
            .where(and(eq(shops.id, shopId), inArray(shops.status, ["pending", "rejected"])))
            .returning({ id: shops.id });
          if (updated.length === 0) throw new ApiError(409, LOCKED);
        } else {
          const base = slugifyShopName(input.name);
          const slug = uniqueSlug(base, await takenSlugs(tx, base));
          shopId = shopIdFor(slug);
          await tx.insert(shops).values({ id: shopId, slug, ownerUserId: user.id, isDemo: false, ...fields });
        }
        if (!input.menu) return shopId;
        // Menu: stable ids by position, extra old items switched off (orders keep their names).
        for (const [i, m] of input.menu.entries()) {
          const row = { name: m.name, description: m.description, priceMyrSen: m.priceMyrSen, category: m.category, icon: "food", active: true, sort: i };
          await tx
            .insert(menuItems)
            .values({ id: menuItemId(shopId, i), shopId, ...row })
            .onConflictDoUpdate({ target: menuItems.id, set: row });
        }
        const keep = new Set(input.menu.map((_, i) => menuItemId(shopId, i)));
        const all = await tx.select({ id: menuItems.id }).from(menuItems).where(eq(menuItems.shopId, shopId));
        for (const r of all) if (!keep.has(r.id)) await tx.update(menuItems).set({ active: false }).where(eq(menuItems.id, r.id));
        return shopId;
      });
      const [row] = await db.select().from(shops).where(eq(shops.id, id));
      return view(row!);
    } catch (e) {
      // Two owners picked the same name at the same moment: try the next slug.
      if (!existing && attempt < 2 && /shops_slug|shops_pkey|duplicate key/i.test(e instanceof Error ? e.message : "")) continue;
      throw e;
    }
  }
  throw new ApiError(409, "Couldn't save that right now. Try again.");
}
