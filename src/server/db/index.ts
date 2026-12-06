import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { serverEnv } from "@/server/env";

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

let pending: Promise<DB> | null = null;

async function connect(): Promise<DB> {
  const url = serverEnv().DATABASE_URL;
  if (url) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const client = postgres(url, { max: 5, prepare: false });
    return drizzle(client, { schema }) as unknown as DB;
  }
  // A hosted mainnet deploy must not fall back to a per-instance database in
  // /tmp: orders would vanish between requests while real money moves.
  if (process.env.VERCEL && process.env.NEXT_PUBLIC_SOLANA_CLUSTER === "mainnet-beta") {
    throw new Error("DATABASE_URL is not set. Mainnet deploys need a real Postgres database.");
  }
  // No DATABASE_URL: embedded Postgres (PGlite) in .data/, migrated and
  // seeded with the demo shop on first use. For local runs and judge mode.
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  // Vercel's filesystem is read-only except /tmp (data there is per-instance:
  // set DATABASE_URL for anything beyond a quick judge-mode look).
  // PGLITE_DIR lets end-to-end tests use their own throwaway database.
  const dir = process.env.PGLITE_DIR || (process.env.VERCEL ? "/tmp/splash-pglite" : path.join(process.cwd(), ".data", "pglite"));
  mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  const { seedDemoShop } = await import("./seed");
  await seedDemoShop(db as unknown as DB);
  return db as unknown as DB;
}

export function getDb(): Promise<DB> {
  // Survive Next.js dev hot reloads with a single connection.
  const g = globalThis as unknown as { __splashDb?: Promise<DB> };
  if (!g.__splashDb) {
    pending ??= connect().catch((e) => {
      pending = null;
      g.__splashDb = undefined;
      throw e;
    });
    g.__splashDb = pending;
  }
  return g.__splashDb;
}

export { schema };
