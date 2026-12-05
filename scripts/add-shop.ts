// Add or update a shop in Shops on Splash, with its menu, from a JSON file.
//
//   pnpm shop:add scripts/shop.example.json        (tsx scripts/add-shop.ts <file>)
//
// Owners normally apply in the app and an admin approves at /admin. This
// script is the operator shortcut: it adds the shop straight as 'live'. The settlement wallet in the file is the
// shop's own PUBLIC address: this script handles no keys, signs nothing and
// moves no money. Prices are integer sen (350 = RM 3.50).
//
// Database: DATABASE_URL if set (Neon or Supabase), else the local embedded
// database in .data/pglite (or PGLITE_DIR). Stop `pnpm dev` first when using
// the embedded one: it allows a single process at a time. The connection
// string is only used to connect; it's never printed.
//
// The shop still needs `register_shop` on-chain before customers can pay it;
// the deployer runs that with their own key.

import { readFileSync } from "node:fs";
import path from "node:path";
import { and, eq, notInArray } from "drizzle-orm";
import { z } from "zod";
import * as schema from "../src/server/db/schema";
import type { DB } from "../src/server/db/index";
import { EXAMPLE_SETTLEMENT_WALLET, menuItemId, shopFileSchema, shopIdFor, type ShopFile } from "../src/lib/shops";

const { shops, menuItems } = schema;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function readShopFile(file: string): ShopFile {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    fail(`Couldn't read ${file}: ${e instanceof Error ? e.message : "unknown error"}`);
  }
  const parsed = shopFileSchema.safeParse(raw);
  if (!parsed.success) fail(`${file} isn't a valid shop file:\n${z.prettifyError(parsed.error)}`);
  if (parsed.data.settlementWallet === EXAMPLE_SETTLEMENT_WALLET) {
    fail("settlementWallet is still the example placeholder. Put the shop's own public wallet address there first.");
  }
  return parsed.data;
}

async function connect(): Promise<{ db: DB; close: () => Promise<void> }> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const client = postgres(url, { max: 1 });
    return { db: drizzle(client, { schema }) as unknown as DB, close: () => client.end() };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), ".data", "pglite");
  console.log(`No DATABASE_URL: using the local database in ${path.relative(process.cwd(), dir) || dir}.`);
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return { db: db as unknown as DB, close: () => client.close() };
}

async function upsertShop(db: DB, shop: ShopFile): Promise<{ id: string; created: boolean; walletChanged: boolean }> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(shops).where(eq(shops.slug, shop.slug));
    const id = existing?.id ?? shopIdFor(shop.slug);
    const fields = {
      name: shop.name,
      category: shop.category,
      city: shop.city,
      walletAddress: shop.settlementWallet,
      ssmNo: shop.ssmNo ?? null,
      isDemo: shop.isDemo,
      status: "live" as const,
      approvedBy: "admin script",
    };
    if (existing) {
      await tx.update(shops).set(fields).where(eq(shops.id, id));
    } else {
      await tx.insert(shops).values({ id, slug: shop.slug, ...fields });
    }

    // Items keep stable ids by position; anything past the new list is
    // switched off, not deleted, so past orders still make sense.
    const ids = shop.menu.map((_, i) => menuItemId(id, i));
    for (const [i, m] of shop.menu.entries()) {
      const row = { name: m.name, description: m.description, priceMyrSen: m.priceMyrSen, icon: m.icon, active: m.active, sort: i };
      await tx
        .insert(menuItems)
        .values({ id: ids[i]!, shopId: id, ...row })
        .onConflictDoUpdate({ target: menuItems.id, set: row });
    }
    await tx
      .update(menuItems)
      .set({ active: false })
      .where(and(eq(menuItems.shopId, id), notInArray(menuItems.id, ids)));

    return { id, created: !existing, walletChanged: Boolean(existing && existing.walletAddress && existing.walletAddress !== shop.settlementWallet) };
  });
}

const file = process.argv[2];
if (!file) fail("Usage: tsx scripts/add-shop.ts <shop.json>   (see scripts/shop.example.json)");

const shop = readShopFile(path.resolve(file));
const { db, close } = await connect();
try {
  const result = await upsertShop(db, shop);
  console.log(`${result.created ? "Added" : "Updated"} ${shop.name} (/shops/${shop.slug}), status live, ${shop.menu.length} menu items.`);
  console.log(`Settlement wallet (public address): ${shop.settlementWallet}`);
  if (result.walletChanged) console.warn("Note: the settlement wallet changed. Re-register the shop on-chain before it takes payments.");
  if (shop.isDemo) console.log('Marked as a demo shop: every screen labels it "Demo shop by Move Labs".');
  console.log("Next: the deployer registers the shop on-chain (register_shop) with their own key.");
} finally {
  await close();
}
