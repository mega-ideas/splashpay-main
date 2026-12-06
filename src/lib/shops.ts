// Shops on Splash (spec 5.7c): the public directory's rules, shared by the
// API, the screens, the admin script (scripts/add-shop.ts) and the tests.
// No server-only or path-alias imports here: tsx runs the admin script
// straight from this file.

import { z } from "zod";
import { isAddress } from "@solana/kit";

export type ShopStatus = "pending" | "approved" | "live" | "rejected";

/**
 * Splash's own cut of a payment, in basis points. Every shop is registered
 * on-chain with this (server/admin.ts) and every payment intent carries a zero
 * fee (server/orders.ts), so "No Splash payment fees" is true while it's 0.
 */
export const SPLASH_FEE_BPS = 0;

/** Only shops that have joined are ever listed: approved by an admin, or live. Never pending or rejected. */
export function isListed(status: string): boolean {
  return status === "approved" || status === "live";
}

/** A listed shop takes orders at the table only when it's live with a wallet. */
export function takesOrders(shop: { status: string; walletAddress: string | null }): boolean {
  return shop.status === "live" && Boolean(shop.walletAddress);
}

export const SHOP_CATEGORIES = ["cafe", "restaurant", "mamak", "bakery"] as const;
export type ShopCategory = (typeof SHOP_CATEGORIES)[number];

const CATEGORY_LABEL: Record<ShopCategory, { one: string; many: string }> = {
  cafe: { one: "Café", many: "Cafés" },
  restaurant: { one: "Restaurant", many: "Restaurants" },
  mamak: { one: "Mamak", many: "Mamak" },
  bakery: { one: "Bakery", many: "Bakeries" },
};

export function categoryLabel(category: string, plural = false): string {
  const l = CATEGORY_LABEL[category as ShopCategory];
  if (!l) return plural ? "Other shops" : "Shop";
  return plural ? l.many : l.one;
}

/** What the directory sends per shop. No wallet address: the list doesn't need it. */
export interface ShopListItem {
  slug: string;
  name: string;
  category: string;
  city: string | null;
  isDemo: boolean;
  takesOrders: boolean;
  /** Active menu item names, so "Search shops or food" finds a shop by its food. */
  foods: string[];
}

export interface ShopsResponse {
  shops: ShopListItem[];
  /** The true number of listed shops for this query (the list may be capped). */
  count: number;
  near: string | null;
}

/** `?near=` is a town or area name, nothing more. */
export const nearSchema = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[\p{L}\p{N} ,.'/-]+$/u, "Use a town or area name.");

/** Read `near` from a query string. Missing or blank means everywhere; anything odd throws a ZodError. */
export function parseNear(params: URLSearchParams): string | null {
  const raw = params.get("near");
  if (raw === null || raw.trim() === "") return null;
  return nearSchema.parse(raw);
}

/** Escape LIKE wildcards so `near` matches literally. */
export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** "1 shop accepts Splash Pay", "3 shops accept Splash Pay in Petaling Jaya". */
export function shopCountLine(count: number, near: string | null): string {
  const head = count === 1 ? "1 shop accepts Splash Pay" : `${count} shops accept Splash Pay`;
  return near ? `${head} in ${near}` : head;
}

/** "Café · SS2, Petaling Jaya". */
export function shopSubtitle(shop: { category: string; city: string | null }): string {
  return [categoryLabel(shop.category), shop.city].filter(Boolean).join(" · ");
}

/** Local search and category filter over the loaded list. */
export function filterShops(list: ShopListItem[], opts: { query?: string; category?: string | null }): ShopListItem[] {
  const q = (opts.query ?? "").trim().toLowerCase();
  return list.filter((s) => {
    if (opts.category && s.category !== opts.category) return false;
    if (!q) return true;
    const hay = [s.name, s.city ?? "", categoryLabel(s.category), ...s.foods].join("\n").toLowerCase();
    return hay.includes(q);
  });
}

/** The categories that actually appear in the list, in a stable order. */
export function presentCategories(list: ShopListItem[]): string[] {
  const seen = new Set(list.map((s) => s.category));
  const known = SHOP_CATEGORIES.filter((c) => seen.has(c));
  const other = [...seen].filter((c) => !(SHOP_CATEGORIES as readonly string[]).includes(c)).sort();
  return [...known, ...other];
}

/** The link a table QR opens: the menu at that table (see lib/qr.ts). */
export function tableLink(appUrl: string, slug: string, table: string | number): string {
  return `${appUrl.replace(/\/+$/, "")}/m/${slug}/t/${table}`;
}

/** The "table" of the counter QR: orders to take away. */
export const TAKEAWAY_TABLE = "takeaway";

/** The counter QR's link: /m/<slug>/t/takeaway. */
export function takeawayLink(appUrl: string, slug: string): string {
  return tableLink(appUrl, slug, TAKEAWAY_TABLE);
}

/** Table counts the owner can pick (plus the one takeaway code). */
export const MIN_TABLES = 1;
export const MAX_TABLES = 20;

export function clampTables(n: unknown): number {
  const v = typeof n === "number" ? n : typeof n === "string" ? Number.parseInt(n, 10) : NaN;
  if (!Number.isFinite(v)) return 8;
  return Math.min(MAX_TABLES, Math.max(MIN_TABLES, Math.round(v)));
}

/** A shop's public page, for sharing. */
export function shopPageLink(appUrl: string, slug: string): string {
  return `${appUrl.replace(/\/+$/, "")}/shops/${slug}`;
}

// ------------------------------------------------------------ owner set-up
// Owners apply on these screens; a Splash admin approves at /admin. Nothing
// about the owner's identity is collected (KYC is design only).

export const SETUP_STEPS = [
  { slug: "start", title: "Set up your shop", step: null },
  { slug: "details", title: "Shop details", step: 1 },
  { slug: "verify", title: "Verify your business", step: 2 },
  { slug: "menu-photo", title: "Menu from a photo", step: 3 },
  { slug: "tables", title: "Table QR codes", step: 4 },
  { slug: "ready", title: "Your shop", step: null },
] as const;

export type SetupSlug = (typeof SETUP_STEPS)[number]["slug"];

export const SETUP_STEP_COUNT = 4;

/** Back and Next for a set-up screen. Back from the first goes to /business; Next from the last too. */
export function setupNav(slug: SetupSlug): { back: string; next: string; step: number | null; title: string } {
  const i = SETUP_STEPS.findIndex((s) => s.slug === slug);
  const here = SETUP_STEPS[i]!;
  const prev = SETUP_STEPS[i - 1];
  const next = SETUP_STEPS[i + 1];
  return {
    back: prev ? `/business/shop/${prev.slug}` : "/business",
    next: next ? `/business/shop/${next.slug}` : "/business",
    step: here.step,
    title: here.title,
  };
}

// ------------------------------------------------------------ admin script
// scripts/add-shop.ts reads a JSON file in this shape. Prices are integer sen.

const MENU_ICONS = ["coffee", "bread", "cake", "bowl", "food"] as const;

/** Orders are capped at RM 200 (server/orders.ts MAX_ORDER_SEN), so no single item costs more. */
export const MAX_ITEM_SEN = 20_000;

export const shopSlugSchema = z
  .string()
  .regex(/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/, "Use 1 to 32 lowercase letters, numbers and hyphens, not starting or ending with a hyphen.");

export const menuItemInputSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    description: z.string().trim().max(120).default(""),
    priceMyrSen: z.number().int("Prices are whole sen, e.g. 350 for RM 3.50.").min(1).max(MAX_ITEM_SEN),
    icon: z.enum(MENU_ICONS).default("food"),
    active: z.boolean().default(true),
  })
  .strict();

export const shopFileSchema = z
  .object({
    slug: shopSlugSchema,
    name: z.string().trim().min(1).max(60),
    category: z.enum(SHOP_CATEGORIES),
    city: z.string().trim().min(1).max(80),
    /** The shop's own settlement wallet: a public address only, never a key. */
    settlementWallet: z.string().trim().refine((a) => isAddress(a), "Not a Solana address."),
    ssmNo: z
      .string()
      .trim()
      .regex(/^\d{12}$/, "SSM registration numbers are 12 digits.")
      .optional(),
    isDemo: z.boolean().default(false),
    menu: z.array(menuItemInputSchema).min(1).max(100),
  })
  .strict()
  .superRefine((shop, ctx) => {
    const seen = new Set<string>();
    shop.menu.forEach((m, i) => {
      const key = m.name.toLowerCase();
      if (seen.has(key)) ctx.addIssue({ code: "custom", path: ["menu", i, "name"], message: `"${m.name}" is on the menu twice.` });
      seen.add(key);
    });
  });

export type ShopFile = z.infer<typeof shopFileSchema>;

/**
 * The placeholder wallet in scripts/shop.example.json: random bytes, nobody
 * holds its key, so money sent there would be lost. The script refuses it.
 */
export const EXAMPLE_SETTLEMENT_WALLET = "98v4Ko9ytuLLaYPro8o7tNTfY3e5trJz2aYnj4LDLmeP";

/** Stable ids, like the seeded demo shop's: shop_<slug>, then <shopId>_item_<n>. */
export function shopIdFor(slug: string): string {
  return `shop_${slug.replace(/-/g, "_")}`;
}

export function menuItemId(shopId: string, index: number): string {
  return `${shopId}_item_${index + 1}`;
}
