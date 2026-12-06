import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/server/db";
import { users, zekeDrafts, zekeMessages } from "@/server/db/schema";
import type { ZekeDraft } from "@/lib/zeke/draft";
import type { Lang } from "@/lib/zeke/copy";

// The Zeke chat, kept so it survives a reload (zeke_messages). Text only:
// what the person typed, or the transcript of what they said, Zeke's replies,
// draft cards (by draft id) and results. Never a photo or a recording.

export const MESSAGES_LIMIT = 50;
const MAX_TEXT = 500;

export type MessageRole = "user" | "zeke";
export type MessageKind = "text" | "draft" | "result" | "error";

export interface NewMessage {
  role: MessageRole;
  kind?: MessageKind;
  text: string;
  draftId?: string | null;
  lang?: Lang;
}

export interface StoredMessage {
  id: string;
  role: MessageRole;
  kind: MessageKind;
  text: string;
  draftId: string | null;
  lang: Lang;
  createdAt: string;
  /** For draft and result messages: the draft as it is now. */
  draft?: ZekeDraft;
}

const newId = () => `zm_${randomUUID().replace(/-/g, "").slice(0, 20)}`;

/**
 * Save messages for a user, in order. Never throws: the chat history is a
 * convenience, and a payment draft must not fail because it couldn't be saved.
 */
export async function saveMessages(userId: string, messages: NewMessage[]): Promise<void> {
  if (!messages.length) return;
  try {
    const db = await getDb();
    const base = Date.now();
    await db.insert(zekeMessages).values(
      messages.map((m, i) => ({
        id: newId(),
        userId,
        role: m.role,
        kind: m.kind ?? "text",
        text: m.text.slice(0, MAX_TEXT),
        draftId: m.draftId ?? null,
        lang: m.lang ?? "en",
        // Keep the order even when both land in the same millisecond.
        createdAt: new Date(base + i),
      })),
    );
  } catch {
    /* history is best effort */
  }
}

async function userIdOf(wallet: string): Promise<string | null> {
  const db = await getDb();
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.walletAddress, wallet)).limit(1);
  return user?.id ?? null;
}

/**
 * The latest messages of the wallet that signed the request, oldest first,
 * with each draft card's draft as it is now. A wallet Splash hasn't seen has
 * none (and no user row is made).
 */
export async function listMessages(
  wallet: string,
  toDraft: (row: typeof zekeDrafts.$inferSelect) => ZekeDraft,
  limit = MESSAGES_LIMIT,
): Promise<StoredMessage[]> {
  const userId = await userIdOf(wallet);
  if (!userId) return [];
  const db = await getDb();
  const rows = await db
    .select()
    .from(zekeMessages)
    .where(eq(zekeMessages.userId, userId))
    .orderBy(desc(zekeMessages.createdAt), desc(zekeMessages.id))
    .limit(limit);
  const ids = [...new Set(rows.flatMap((r) => (r.draftId ? [r.draftId] : [])))];
  const drafts = ids.length
    ? await db
        .select()
        .from(zekeDrafts)
        .where(and(eq(zekeDrafts.userId, userId), inArray(zekeDrafts.id, ids)))
    : [];
  const byId = new Map(drafts.map((d) => [d.id, toDraft(d)]));
  return rows.reverse().map((r) => {
    const draft = r.draftId ? byId.get(r.draftId) : undefined;
    return {
      id: r.id,
      role: r.role,
      kind: r.kind,
      text: r.text,
      draftId: r.draftId,
      lang: r.lang,
      createdAt: r.createdAt.toISOString(),
      ...(draft ? { draft } : {}),
    };
  });
}

/** Delete the wallet's chat messages. Drafts and payments stay. Returns how many went. */
export async function clearMessages(wallet: string): Promise<number> {
  const userId = await userIdOf(wallet);
  if (!userId) return 0;
  const db = await getDb();
  const gone = await db.delete(zekeMessages).where(eq(zekeMessages.userId, userId)).returning({ id: zekeMessages.id });
  return gone.length;
}
