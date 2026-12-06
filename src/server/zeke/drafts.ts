import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull, ne } from "drizzle-orm";
import { getDb } from "@/server/db";
import { transfers, users, zekeDrafts } from "@/server/db/schema";
import { ApiError } from "@/server/errors";
import { ensureUser } from "@/server/wallet-auth";
import { buildSend, lookupHandle } from "@/server/send";
import { listContacts } from "@/server/contacts";
import { listMessages, saveMessages, type NewMessage, type StoredMessage } from "@/server/zeke/messages";
import { publicConfig } from "@/lib/config";
import { formatRinggit, formatUnits } from "@/lib/money";
import { tokenByMint, tokenBySymbol, type TokenSymbol } from "@/lib/solana/tokens";
import { getFx } from "@/server/coingecko";
import { valueSen } from "@/server/spend";
import { zekeCapSen } from "@/lib/zeke/parse";
import {
  canReview,
  draftAmountCovered,
  checkMarkSending,
  draftPhase,
  isExpired,
  openDrafts,
  planDraft,
  type DraftIntent,
  type DraftPlan,
  type DraftRequest,
  type DraftSending,
  type ZekeDraft,
} from "@/lib/zeke/draft";
import { asLang, zekeText, type Lang } from "@/lib/zeke/copy";

// Zeke drafts live in zeke_drafts (spec section 4). A draft is a suggestion:
// it holds who, how much and when it expires. Money only moves when the
// person builds it and signs it in their own wallet.
//
// A draft's life: open -> (signed) sending -> paid. Once the person signs,
// the screen tells the server the signature straight away (markDraftSending),
// before Solana confirms. From then on the draft is never offered for
// approval again and the server won't build another send for it, so a slow
// confirmation can't lead to paying twice.

type StoredIntent = DraftIntent & { signature?: string; sending?: DraftSending; lang?: Lang };

/**
 * Does a recorded send pay this draft? The token and amount must be the ones
 * the app reported when it was signed, and worth the draft's ringgit amount
 * (2% slack for the USD rate moving between build and record).
 */
async function paysDraft(intent: StoredIntent, sent: { mint: string; amountBase: bigint }): Promise<boolean> {
  const token = tokenByMint(publicConfig.cluster, sent.mint);
  if (!token) return false;
  if (intent.sending && (intent.sending.symbol !== token.symbol || BigInt(intent.sending.amountBase) !== sent.amountBase)) return false;
  const fx = await getFx().catch(() => null);
  if (!fx) return Boolean(intent.sending);
  return draftAmountCovered(BigInt(intent.amountSen), valueSen(token, sent.amountBase, fx));
}

function toDraft(row: typeof zekeDrafts.$inferSelect): ZekeDraft {
  const { signature: _signature, sending, lang: _lang, ...intent } = row.intentJson as StoredIntent;
  return {
    ...intent,
    id: row.id,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    txSig: row.txSig ?? null,
    sending: sending ?? null,
  };
}

const userText = (req: DraftRequest): string =>
  req.source === "upload" ? `From an upload: @${req.to} · ${formatRinggit(req.amountSen)}` : req.text;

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
  const user = await ensureUser(wallet);
  const asked: NewMessage = { role: "user", text: userText(req), lang: plan.lang };
  if (plan.status !== "draft") {
    await saveMessages(user.id, [asked, { role: "zeke", kind: "error", text: plan.reason, lang: plan.lang }]);
    return plan;
  }

  const db = await getDb();
  const id = `zd_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const stored: StoredIntent = { ...plan.intent, lang: plan.lang };
  const [row] = await db.insert(zekeDrafts).values({ id, userId: user.id, intentJson: stored, status: "draft" }).returning();
  if (!row) throw new Error("could not store draft");
  const summary = `Draft: ${formatRinggit(BigInt(plan.intent.amountSen))} to @${plan.intent.to.handle}`;
  await saveMessages(user.id, [asked, { role: "zeke", kind: "draft", text: summary, draftId: id, lang: plan.lang }]);
  return { status: "draft", draft: toDraft(row), lang: plan.lang };
}

/** At most this many open drafts come back after a reload. */
export const OPEN_DRAFTS_LIMIT = 10;

/**
 * The open, unexpired drafts of the wallet that signed the request, oldest
 * first, so the screen can show them again after a reload. Only that wallet's
 * own drafts: the user is looked up by the proven wallet, never by an id the
 * browser sends. A wallet Splash hasn't seen has none (and no row is made).
 * Signed ("sending") drafts are not open: they come back with `sending`.
 */
export async function listOpenDrafts(wallet: string, now = Date.now()): Promise<ZekeDraft[]> {
  return (await listDraftsForScreen(wallet, now)).open;
}

/** Open drafts plus signed drafts still waiting for Solana, for the screen. */
export async function listDraftsForScreen(wallet: string, now = Date.now()): Promise<{ open: ZekeDraft[]; sending: ZekeDraft[] }> {
  const db = await getDb();
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.walletAddress, wallet)).limit(1);
  if (!user) return { open: [], sending: [] };
  const rows = await db
    .select()
    .from(zekeDrafts)
    .where(and(eq(zekeDrafts.userId, user.id), eq(zekeDrafts.status, "draft")))
    .orderBy(desc(zekeDrafts.createdAt))
    .limit(OPEN_DRAFTS_LIMIT * 3);
  const all = rows.map(toDraft);
  return {
    open: openDrafts(all, now).slice(-OPEN_DRAFTS_LIMIT),
    sending: all.filter((d) => draftPhase(d, now) === "sending").reverse(),
  };
}

/** The wallet's chat history, each draft card with its draft as it is now. */
export function listChat(wallet: string): Promise<StoredMessage[]> {
  return listMessages(wallet, toDraft);
}

async function ownDraft(wallet: string, id: string) {
  const user = await ensureUser(wallet);
  const db = await getDb();
  const rows = await db
    .select()
    .from(zekeDrafts)
    .where(and(eq(zekeDrafts.id, id), eq(zekeDrafts.userId, user.id)))
    .limit(1);
  const row = rows[0];
  if (!row) throw new ApiError(404, "No such draft.");
  return { user, row, db };
}

/**
 * Build the send for an open draft, from the draft's own recipient and
 * amount. Refused once the draft has a signature (it's being paid), is
 * closed, or has expired: that is what stops a second payment.
 */
export async function buildDraftSend(wallet: string, id: string, symbol: TokenSymbol, now = Date.now()) {
  const { row } = await ownDraft(wallet, id);
  const draft = toDraft(row);
  if (!canReview(draft, now)) {
    const phase = draftPhase(draft, now);
    throw new ApiError(
      409,
      phase === "sending"
        ? "This draft is already being paid. Check Recent activity before paying again."
        : phase === "expired"
          ? zekeText("en").expired
          : `This draft is already ${phase}.`,
    );
  }
  // The @handle must still be the wallet Zeke drafted to (checked before anything is held).
  return buildSend({
    from: wallet,
    toHandle: draft.to.handle,
    symbol,
    amountSen: BigInt(draft.amountSen),
    expect: { address: draft.to.address, moved: zekeText("en").handleMoved(draft.to.handle) },
  });
}

/**
 * Note the signature of the send the person just signed for this draft,
 * before Solana confirms it. The draft stays "draft" but is now "sending":
 * never offered for approval again. The same signature twice is fine; a
 * different one is refused.
 */
export async function markDraftSending(
  wallet: string,
  id: string,
  signature: string,
  sent: { symbol: TokenSymbol; amountBase: string },
  now = new Date(),
): Promise<ZekeDraft> {
  const { row, db } = await ownDraft(wallet, id);
  const check = checkMarkSending({ status: row.status, txSig: row.txSig }, signature);
  if (!check.ok) throw new ApiError(409, check.reason);
  if (check.already) return toDraft(row);
  const intent = row.intentJson as StoredIntent;
  const sending: DraftSending = { symbol: sent.symbol, amountBase: sent.amountBase, at: now.toISOString() };
  // Only the first signature wins, even if two requests race.
  const [updated] = await db
    .update(zekeDrafts)
    .set({ txSig: signature, intentJson: { ...intent, sending } })
    .where(and(eq(zekeDrafts.id, id), eq(zekeDrafts.status, "draft"), isNull(zekeDrafts.txSig)))
    .returning();
  if (updated) return toDraft(updated);
  const [again] = await db.select().from(zekeDrafts).where(eq(zekeDrafts.id, id)).limit(1);
  const recheck = checkMarkSending({ status: again!.status, txSig: again!.txSig }, signature);
  if (!recheck.ok) throw new ApiError(409, recheck.reason);
  return toDraft(again!);
}

function resultText(intent: StoredIntent, kind: "paid" | "cancelled" | "expired" | "failed"): string {
  const say = zekeText(asLang(intent.lang));
  if (kind === "failed") return say.failedResult;
  const amount = formatRinggit(BigInt(intent.amountSen));
  if (kind === "cancelled") return say.cancelledResult(amount, intent.to.handle);
  if (kind === "expired") return say.expiredResult(amount, intent.to.handle);
  const s = intent.sending;
  // Every allowlisted token has 6 decimals; the table is the source when it lists it.
  const decimals = s ? (tokenBySymbol(publicConfig.cluster, s.symbol)?.decimals ?? 6) : 6;
  const token = s ? `${formatUnits(BigInt(s.amountBase), decimals, 2)} ${s.symbol}` : null;
  return say.paidResult(amount, intent.to.handle, token);
}

/**
 * Close a draft: "approved" once the send it opened is recorded on Solana
 * (signed by the person, checked by /api/send/record), "rejected" when they
 * cancel it. A draft past its expiry is closed as "expired" instead. Zeke
 * posts the result in the chat.
 */
export async function closeDraft(
  wallet: string,
  id: string,
  next: "approved" | "rejected",
  signature?: string,
  /** Rejected because its signed send didn't go through on Solana. */
  opts: { failed?: boolean } = {},
): Promise<ZekeDraft> {
  const { user, row, db } = await ownDraft(wallet, id);
  if (row.status !== "draft") throw new ApiError(409, `This draft is already ${row.status}.`);
  const intent = row.intentJson as StoredIntent;

  let status: ZekeDraft["status"] = next;
  if (next === "approved") {
    if (!signature) throw new ApiError(400, "Approve by signing the send.");
    const sent = await db
      .select({ id: transfers.id, mint: transfers.mint, amountBase: transfers.amountBase })
      .from(transfers)
      .where(and(eq(transfers.txSig, signature), eq(transfers.fromUser, wallet), eq(transfers.toUser, intent.to.address)))
      .limit(1);
    if (!sent[0]) throw new ApiError(409, "That send isn't recorded yet.");
    if (!(await paysDraft(intent, sent[0]))) throw new ApiError(409, "That send doesn't match this draft's amount.");
  } else if (!row.txSig && isExpired(intent)) {
    status = "expired";
  }
  const [updated] = await db
    .update(zekeDrafts)
    .set({
      status,
      ...(signature ? { txSig: row.txSig ?? signature } : {}),
      intentJson: signature ? { ...intent, signature } : intent,
    })
    .where(and(eq(zekeDrafts.id, id), eq(zekeDrafts.status, "draft")))
    .returning();
  if (!updated) throw new ApiError(409, "This draft just changed. Reload to see it.");
  await saveMessages(user.id, [
    { role: "zeke", kind: "result", text: resultText(intent, status === "approved" ? "paid" : status === "expired" ? "expired" : opts.failed && row.txSig ? "failed" : "cancelled"), draftId: id, lang: asLang(intent.lang) },
  ]);
  return toDraft(updated);
}

/**
 * Close a draft once its send is recorded (called from recordSend). Safe to
 * call twice; a draft that's already closed is left alone. The send must go
 * to the wallet the draft named, or the draft stays open. Zeke posts
 * "Paid RM 50.00 to @aisyah" in the chat, once.
 */
export async function settleDraftBySignature(
  wallet: string,
  id: string,
  signature: string,
  toAddress: string,
  sent: { mint: string; amountBase: bigint },
): Promise<void> {
  const user = await ensureUser(wallet);
  const db = await getDb();
  const rows = await db
    .select()
    .from(zekeDrafts)
    .where(and(eq(zekeDrafts.id, id), eq(zekeDrafts.userId, user.id)))
    .limit(1);
  const row = rows[0];
  if (!row || row.status === "approved") return;
  const intent = row.intentJson as StoredIntent;
  if (intent.to.address !== toAddress) return;
  // Signed under this draft already? Then only that signature settles it.
  if (row.txSig && row.txSig !== signature) return;
  if (!(await paysDraft(intent, sent))) return;
  const [updated] = await db
    .update(zekeDrafts)
    .set({ status: "approved", txSig: row.txSig ?? signature, intentJson: { ...intent, signature } })
    .where(and(eq(zekeDrafts.id, id), ne(zekeDrafts.status, "approved")))
    .returning({ id: zekeDrafts.id });
  if (!updated) return;
  await saveMessages(user.id, [{ role: "zeke", kind: "result", text: resultText(intent, "paid"), draftId: id, lang: asLang(intent.lang) }]);
}
