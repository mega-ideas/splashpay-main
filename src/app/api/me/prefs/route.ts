import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { userPrefs } from "@/server/db/schema";
import { handle, json } from "@/server/http";
import { ensureUser, requireWallet } from "@/server/wallet-auth";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { APPEARANCES, CARD_COLORS, DEFAULT_PREFS, PALETTES, isSafeImageUrl, type Prefs } from "@/lib/prefs";
import { DISPLAY_CURRENCIES, isDisplayCurrency } from "@/lib/currency";

// The signed-in user's look and card design (D56-D58). Wallet proof required,
// as for /api/activity. Nothing here moves or holds money.

type Row = typeof userPrefs.$inferSelect;

function view(row: Row | undefined): Prefs {
  if (!row) return DEFAULT_PREFS;
  return {
    theme: row.theme,
    appearance: row.appearance,
    floatingZeke: row.floatingZeke,
    cardColor: row.cardColor ?? null,
    cardNftAssetId: row.cardNftAssetId ?? null,
    cardNftImageUrl: row.cardNftImageUrl ?? null,
    cardNftCheckedAt: row.cardNftCheckedAt?.toISOString() ?? null,
    cardWaitlistAt: row.cardWaitlistAt?.toISOString() ?? null,
    // A code the column holds but this build no longer knows is read as unset,
    // so the browser's locale decides rather than the screen breaking.
    displayCurrency: isDisplayCurrency(row.displayCurrency) ? row.displayCurrency : null,
  };
}

async function load(wallet: string) {
  const user = await ensureUser(wallet);
  const db = await getDb();
  const rows = await db.select().from(userPrefs).where(eq(userPrefs.userId, user.id)).limit(1);
  return { user, db, row: rows[0] };
}

export async function GET(req: Request) {
  try {
    const wallet = requireWallet(req);
    rateLimit("read", `${clientKey(req)}:${wallet}:prefs`);
    const { row } = await load(wallet);
    return json(view(row));
  } catch (e) {
    return handle(e);
  }
}

// Every field optional; only allowed values. A Solana asset id is base58.
const Patch = z
  .object({
    theme: z.enum(PALETTES),
    appearance: z.enum(APPEARANCES),
    floatingZeke: z.boolean(),
    cardColor: z.enum(CARD_COLORS).nullable(),
    cardNftAssetId: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/).nullable(),
    cardNftImageUrl: z.string().max(2048).refine(isSafeImageUrl).nullable(),
    /** true marks "Join the waitlist" now; nothing is issued. */
    cardWaitlist: z.literal(true),
    /** null puts the user back on their browser's locale. */
    displayCurrency: z.enum(DISPLAY_CURRENCIES).nullable(),
  })
  .partial()
  .strict();

export async function PATCH(req: Request) {
  try {
    const wallet = requireWallet(req);
    rateLimit("read", `${clientKey(req)}:${wallet}:prefs`);
    const body = Patch.parse(await req.json());
    // The NFT id and image travel together: both set or both cleared.
    if ((body.cardNftAssetId === undefined) !== (body.cardNftImageUrl === undefined)) return json({ error: "Bad request." }, { status: 400 });
    if ((body.cardNftAssetId === null) !== (body.cardNftImageUrl === null)) return json({ error: "Bad request." }, { status: 400 });
    const { user, db, row } = await load(wallet);
    const now = new Date();
    const set: Partial<typeof userPrefs.$inferInsert> = { updatedAt: now };
    if (body.theme !== undefined) set.theme = body.theme;
    if (body.appearance !== undefined) set.appearance = body.appearance;
    if (body.floatingZeke !== undefined) set.floatingZeke = body.floatingZeke;
    if (body.cardColor !== undefined) set.cardColor = body.cardColor;
    if (body.cardNftAssetId !== undefined) {
      set.cardNftAssetId = body.cardNftAssetId;
      set.cardNftImageUrl = body.cardNftImageUrl ?? null;
      set.cardNftCheckedAt = body.cardNftAssetId ? now : null;
    }
    if (body.displayCurrency !== undefined) set.displayCurrency = body.displayCurrency;
    if (body.cardWaitlist) set.cardWaitlistAt = now;
    if (row) await db.update(userPrefs).set(set).where(eq(userPrefs.userId, user.id));
    else await db.insert(userPrefs).values({ userId: user.id, ...set });
    const again = await db.select().from(userPrefs).where(eq(userPrefs.userId, user.id)).limit(1);
    return json(view(again[0]));
  } catch (e) {
    return handle(e);
  }
}
