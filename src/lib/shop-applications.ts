// A shop owner applying to take Splash Pay (Business set-up), and the rules a
// Splash admin's review follows. Shared by the API, the screens and the tests.
//
// What's collected: the shop's name, type, area, an optional SSM business
// registration number, its menu (integer sen), and the wallet that receives
// takings. No personal ID of any kind (no MyKad, passport or selfie).

import { z } from "zod";
import { isAddress } from "@solana/kit";
import { MAX_ITEM_SEN, SHOP_CATEGORIES, shopSlugSchema, type ShopStatus } from "@/lib/shops";
import { parseRinggit, formatRinggit } from "@/lib/money";

export const MAX_MENU_ITEMS = 50;

/** Menu sections the owner is offered; they may type their own. */
export const MENU_CATEGORY_SUGGESTIONS = ["Drinks", "Food", "Toast", "Kuih", "Rice", "Dessert"] as const;
export const MAX_MENU_CATEGORY = 24;

const text = (max: number) => z.string().trim().min(1).max(max);

/** Letters, numbers, spaces and everyday punctuation. No markup, no control characters. */
const PLAIN = /^[\p{L}\p{N}\p{M} ,.'&()/:+!-]+$/u;
const plain = (max: number, what: string) => text(max).regex(PLAIN, `Use letters, numbers and simple punctuation in the ${what}.`);

export const applicationMenuItemSchema = z
  .object({
    name: plain(60, "item name"),
    description: z
      .string()
      .trim()
      .max(120)
      .refine((s) => s === "" || PLAIN.test(s), "Use letters, numbers and simple punctuation in the description.")
      .default(""),
    priceMyrSen: z.number().int("Prices are whole sen, e.g. 350 for RM 3.50.").min(1).max(MAX_ITEM_SEN),
    /** Optional menu section ("Drinks"); empty means none. */
    category: z
      .string()
      .trim()
      .max(MAX_MENU_CATEGORY, `Keep the category to ${MAX_MENU_CATEGORY} characters.`)
      .refine((s) => s === "" || PLAIN.test(s), "Use letters, numbers and simple punctuation in the category.")
      .default(""),
  })
  .strict();

export type ApplicationMenuItem = z.infer<typeof applicationMenuItemSchema>;

export const applicationSchema = z
  .object({
    name: plain(60, "shop name"),
    category: z.enum(SHOP_CATEGORIES),
    /** Area and town, e.g. "SS2, Petaling Jaya". Shown in Shops on Splash. */
    city: plain(80, "area"),
    /** Optional SSM business registration number (12 digits). Not a personal ID. */
    ssmNo: z
      .string()
      .trim()
      .transform((s) => s.replace(/[\s-]/g, ""))
      .refine((s) => s === "" || /^\d{12}$/.test(s), "SSM registration numbers are 12 digits.")
      .transform((s) => (s === "" ? null : s))
      .nullable()
      .default(null),
    /** The wallet that receives takings: the owner's own, proven by signature. */
    settlementWallet: z.string().trim().refine((a) => isAddress(a), "Not a Solana address."),
    /**
     * The menu. Left out when the owner sends their details (step 1), before
     * there is one: the saved menu is then kept as it is.
     */
    menu: z.array(applicationMenuItemSchema).min(1, "Add at least one item to your menu.").max(MAX_MENU_ITEMS).optional(),
  })
  .strict()
  .superRefine((a, ctx) => {
    const seen = new Set<string>();
    a.menu?.forEach((m, i) => {
      const key = m.name.toLowerCase();
      if (seen.has(key)) ctx.addIssue({ code: "custom", path: ["menu", i, "name"], message: `"${m.name}" is on the menu twice.` });
      seen.add(key);
    });
  });

export type ApplicationInput = z.input<typeof applicationSchema>;
export type Application = z.output<typeof applicationSchema>;

/** The first problem in plain words, for the screen. */
export function firstProblem(e: z.ZodError): string {
  const issue = e.issues[0];
  if (!issue) return "Something in the form isn't right.";
  const where = issue.path[0] === "menu" && typeof issue.path[1] === "number" ? `Menu item ${issue.path[1] + 1}: ` : "";
  return `${where}${issue.message}`;
}

/**
 * A URL slug from a shop name: lowercase ASCII letters, digits and hyphens,
 * at most `max` characters, never starting or ending with a hyphen. The
 * on-chain shop id is the slug, so it must stay within 32 bytes.
 */
export function slugifyShopName(name: string, max = 32): string {
  const ascii = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const cut = ascii.slice(0, max).replace(/-+$/g, "");
  return cut || "shop";
}

/** The first free slug: `base`, then `base-2`, `base-3`… always valid and at most 32 characters. */
export function uniqueSlug(base: string, taken: ReadonlySet<string>): string {
  for (let n = 1; n < 1000; n++) {
    const suffix = n === 1 ? "" : `-${n}`;
    const candidate = `${base.slice(0, 32 - suffix.length).replace(/-+$/g, "")}${suffix}`;
    if (shopSlugSchema.safeParse(candidate).success && !taken.has(candidate)) return candidate;
  }
  throw new Error("no free slug");
}

/** What the owner typed for one menu item, before it's checked. */
export interface MenuItemEntry {
  name: string;
  description: string;
  /** Ringgit as typed, e.g. "3.50". */
  price: string;
  category: string;
}

/**
 * Check one item for the owner's menu editor: a name, a price in ringgit
 * (stored as whole sen), an optional category, and no name twice. `editing`
 * is the index of the item being changed, so it doesn't clash with itself.
 */
export function checkMenuItem(
  entry: MenuItemEntry,
  menu: ReadonlyArray<{ name: string }>,
  editing: number | null = null,
): { ok: true; item: ApplicationMenuItem } | { ok: false; problem: string } {
  let sen: number;
  try {
    sen = Number(parseRinggit(entry.price));
  } catch {
    return { ok: false, problem: "Type the price in ringgit, e.g. 3.50." };
  }
  const name = entry.name.trim();
  if (!name) return { ok: false, problem: "Give the item a name." };
  if (sen < 1 || sen > MAX_ITEM_SEN) return { ok: false, problem: `Prices go from RM 0.01 to ${formatRinggit(MAX_ITEM_SEN)}.` };
  if (menu.some((m, i) => i !== editing && m.name.trim().toLowerCase() === name.toLowerCase())) {
    return { ok: false, problem: `"${name}" is on the menu already.` };
  }
  if (editing === null && menu.length >= MAX_MENU_ITEMS) return { ok: false, problem: `Up to ${MAX_MENU_ITEMS} items for now.` };
  const r = applicationMenuItemSchema.safeParse({ name, description: entry.description, priceMyrSen: sen, category: entry.category });
  if (!r.success) return { ok: false, problem: r.error.issues[0]?.message ?? "Something in this item isn't right." };
  return { ok: true, item: r.data };
}

// ------------------------------------------------------------ review

/** What the owner sees for each status. */
export const OWNER_STATUS: Record<ShopStatus, { label: string; body: string }> = {
  pending: {
    label: "Waiting for approval",
    body: "A Splashz admin checks every shop, usually within 1 working day. You can still change your application until then.",
  },
  approved: {
    label: "Approved",
    body: "Your shop is in Shops on Splashz. Splashz is getting it ready to take payments; tables can't pay yet.",
  },
  live: {
    label: "Live",
    body: "Customers can scan your table codes, order and pay. Takings go straight to your own wallet.",
  },
  rejected: {
    label: "Not approved",
    body: "A Splashz admin couldn't approve your shop yet. Fix what they asked for and send it again.",
  },
};

/** The Splash review's chip on the Verify step. */
export const REVIEW_CHIP: Record<ShopStatus, string> = {
  pending: "In review",
  approved: "Approved",
  live: "Live",
  rejected: "Not approved",
};

/** The owner can change their application while it waits, or after it was turned down. */
export function ownerCanEdit(status: ShopStatus): boolean {
  return status === "pending" || status === "rejected";
}

/**
 * The status after the owner saves their application: a new one, a change
 * while waiting, or "Fix and send again" after a rejection all wait for an
 * admin again. Once approved, only Splash can change it.
 */
export function statusAfterOwnerSave(current: ShopStatus | null): "pending" {
  if (current !== null && !ownerCanEdit(current)) throw new Error(`the owner can't change a ${current} shop`);
  return "pending";
}

export type AdminAction = "approve" | "reject" | "golive" | "pause" | "delete";

/** Which admin actions a status allows. */
export function allowedActions(status: ShopStatus): AdminAction[] {
  switch (status) {
    case "pending":
      return ["approve", "reject", "delete"];
    case "approved":
      return ["golive"];
    case "live":
      return ["pause"];
    case "rejected":
      // The owner fixes it and sends it again (back to pending), or an admin removes it.
      return ["delete"];
  }
}

/** The status an action moves a shop to. */
export function nextStatus(status: ShopStatus, action: Exclude<AdminAction, "delete">): ShopStatus {
  if (!allowedActions(status).includes(action)) throw new Error(`can't ${action} a ${status} shop`);
  if (action === "approve") return "approved";
  if (action === "reject") return "rejected";
  if (action === "golive") return "live";
  // Pause: back to approved. Still listed, but createCheckout refuses anything not live.
  return "approved";
}

export const MAX_REJECT_REASON = 280;

/** Why an admin turned an application down. The owner sees it, so it's required and short. */
export const rejectReasonSchema = z
  .string()
  .trim()
  .min(1, "Give the owner a reason.")
  .max(MAX_REJECT_REASON, `Keep the reason to ${MAX_REJECT_REASON} characters.`)
  .refine((s) => [...s].every((c) => c === "\n" || (c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127)), "Use plain text in the reason.");

/** Order for the admin list: applications first, then approved, live, not approved; by name within each. */
export function adminSort<T extends { status: string; name: string }>(rows: T[]): T[] {
  const rank: Record<string, number> = { pending: 0, approved: 1, live: 2, rejected: 3 };
  return [...rows].sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || a.name.localeCompare(b.name));
}

// ------------------------------------------------------------ API shapes

export interface SettlementOption {
  address: string;
  /** "splash" is the owner's own Splash wallet; anything else is a wallet they linked by signing. */
  kind: "splash" | "phantom" | "metamask" | "binance_web3" | "exchange_declared";
}

export interface MyApplication {
  id: string;
  slug: string;
  name: string;
  category: string;
  city: string | null;
  ssmNo: string | null;
  status: ShopStatus;
  /** Set only while the status is "rejected". */
  rejectReason: string | null;
  settlementWallet: string;
  menu: ApplicationMenuItem[];
  takesOrders: boolean;
}

export interface MyShopResponse {
  wallet: string;
  settlementOptions: SettlementOption[];
  application: MyApplication | null;
}
