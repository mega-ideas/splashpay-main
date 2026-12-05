import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { transfers, users, zekeDrafts } from "@/server/db/schema";
import { ApiError } from "@/server/errors";
import { ensureUser } from "@/server/wallet-auth";
import { lookupHandle } from "@/server/send";
import { listContacts } from "@/server/contacts";
import { publicConfig } from "@/lib/config";
import { zekeCapSen } from "@/lib/zeke/parse";
import { isExpired, openDrafts, planDraft, type DraftIntent, type DraftPlan, type DraftRequest, type ZekeDraft } from "@/lib/zeke/draft";
import type { Lang } from "@/lib/zeke/copy";

// Zeke drafts live in zeke_drafts (spec section 4). A draft is a suggestion:
// it holds who, how much and when it expires. Money only moves when the
// person builds it through Send and signs it in their own wallet.

type StoredIntent = DraftIntent & { signature?: string };

function toDraft(row: typeof zekeDrafts.$inferSelect): ZekeDraft {
  const intent = row.intentJson as StoredIntent;
  return {
    ...intent,
    id: row.id,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function createDraft(
  wallet: string,
  req: DraftRequest,
): Promise<{ status: "draft"; draft: ZekeDraft; lang: Lang } | Exclude<DraftPlan, { status: "draft" }>> {
  const plan = await planDraft(req, {
    self: wallet,
    // Your contacts (saved, and people you've sent to, as /api/contacts lists
    // them): the allowlist for bare names and uploads.
    contacts: (await listContacts(wallet, true)).map((c) => ({ handle: c.handle, address: c.address })),
    resolveHandle: lookupHandle,
    capSen: zekeCapSen(publicConfig.cluster),
  });
  if (plan.status !== "draft") return plan;

  const user = await ensureUser(wallet);
  const db = await getDb();
  const id = `zd_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const [row] = await db.insert(zekeDrafts).values({ id, userId: user.id, intentJson: plan.intent, status: "draft" }).returning();
  if (!row) throw new Error("could not store draft");
  return { status: "draft", draft: toDraft(row), lang: plan.lang };
}

/** At most this many open drafts come back after a reload. */
export const OPEN_DRAFTS_LIMIT = 10;

/**
 * The open, unexpired drafts of the wallet that signed the request, oldest
 * first, so the screen can show them again after a reload. Only that wallet's
 * own drafts: the user is looked up by the proven wallet, never by an id the
 * browser sends. A wallet Splash hasn't seen has none (and no row is made).
 */
export async function listOpenDrafts(wallet: string, now = Date.now()): Promise<ZekeDraft[]> {
  const db = await getDb();
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.walletAddress, wallet)).limit(1);
  if (!user) return [];
  const rows = await db
    .select()
    .from(zekeDrafts)
    .where(and(eq(zekeDrafts.userId, user.id), eq(zekeDrafts.status, "draft")))
    .orderBy(desc(zekeDrafts.createdAt))
    .limit(OPEN_DRAFTS_LIMIT * 3);
  return openDrafts(rows.map(toDraft), now).slice(-OPEN_DRAFTS_LIMIT);
}

/**
 * Close a draft: "approved" once the send it opened is recorded on Solana
 * (signed by the person, checked by /api/send/record), "rejected" when they
 * cancel it. A draft past its expiry is closed as "expired" instead.
 */
export async function closeDraft(wallet: string, id: string, next: "approved" | "rejected", signature?: string): Promise<ZekeDraft> {
  const user = await ensureUser(wallet);
  const db = await getDb();
  const rows = await db
    .select()
    .from(zekeDrafts)
    .where(and(eq(zekeDrafts.id, id), eq(zekeDrafts.userId, user.id)))
    .limit(1);
  const row = rows[0];
  if (!row) throw new ApiError(404, "No such draft.");
  if (row.status !== "draft") throw new ApiError(409, `This draft is already ${row.status}.`);
  const intent = row.intentJson as StoredIntent;

  let status: ZekeDraft["status"] = next;
  if (next === "approved") {
    if (!signature) throw new ApiError(400, "Approve by signing the send.");
    const sent = await db
      .select({ id: transfers.id })
      .from(transfers)
      .where(and(eq(transfers.txSig, signature), eq(transfers.fromUser, wallet), eq(transfers.toUser, intent.to.address)))
      .limit(1);
    if (!sent[0]) throw new ApiError(409, "That send isn't recorded yet.");
  } else if (isExpired(intent)) {
    status = "expired";
  }
  const [updated] = await db
    .update(zekeDrafts)
    .set({ status, intentJson: signature ? { ...intent, signature } : intent })
    .where(eq(zekeDrafts.id, id))
    .returning();
  return toDraft(updated!);
}
