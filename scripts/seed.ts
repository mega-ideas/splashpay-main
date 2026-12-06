// Seed the demo shop into DATABASE_URL. Idempotent.
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../src/server/db/schema";
import { seedDemoShop } from "../src/server/db/seed";
import type { DB } from "../src/server/db/index";

// Read .env.local / .env when present, like Next does (shell values win).
for (const f of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(f);
  } catch {
    /* no such file */
  }
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}
const client = postgres(url, { max: 1 });
await seedDemoShop(drizzle(client, { schema }) as unknown as DB);
await client.end();
console.log("Demo shop seeded.");
