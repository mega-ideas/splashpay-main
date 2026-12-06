import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { users } from "@/server/db/schema";
import { ApiError } from "@/server/errors";
import { ensureUser } from "@/server/wallet-auth";
import { checkDisplayName } from "@/lib/display-name";

// The public profile behind /api/me: @handle and display name. Handles are
// claimed in src/server/send.ts; the display name is set here.

export interface Profile {
  handle: string | null;
  displayName: string | null;
}

export async function profileOf(wallet: string): Promise<Profile> {
  const db = await getDb();
  const rows = await db
    .select({ handle: users.handle, displayName: users.displayName })
    .from(users)
    .where(eq(users.walletAddress, wallet))
    .limit(1);
  return { handle: rows[0]?.handle ?? null, displayName: rows[0]?.displayName ?? null };
}

/** Save the display name for a wallet (the caller has checked the wallet proof). */
export async function setDisplayName(wallet: string, input: unknown): Promise<Profile> {
  const check = checkDisplayName(input);
  if (!check.ok) throw new ApiError(400, check.reason);
  const user = await ensureUser(wallet);
  const db = await getDb();
  await db.update(users).set({ displayName: check.name }).where(eq(users.id, user.id));
  return { handle: user.handle ?? null, displayName: check.name };
}
