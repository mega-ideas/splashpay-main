// Zeke's draft rules (spec 5.7). Pure, so the server, the screen and the eval
// agree. Zeke only ever drafts; every draft opens the same approve sheet and
// the person signs it themselves in their own wallet.
//
// - The recipient is someone you've sent to before (your contacts), or an
//   @handle that resolves to a Splash user. A new @handle is drafted as
//   first-time, so the approve sheet asks you to check their wallet.
// - A bare name must be a saved contact. So must anyone picked from a photo or
//   PDF: text on a bill can't introduce a new recipient.
// - Never a raw address (from typing, speech or a photo).
// - Drafts expire after DRAFT_TTL_MS.

import { formatRinggit } from "@/lib/money";
import { checkHandle } from "@/lib/handles";
import { parseRequest, type RefusalCode, type SendIntent } from "@/lib/zeke/parse";
import { zekeText, type Lang } from "@/lib/zeke/copy";

export const DRAFT_TTL_MS = 10 * 60_000;

export type DraftSource = "typed" | "voice" | "upload";

export interface Contact {
  handle: string;
  address: string;
}

export interface DraftIntent {
  kind: "send";
  to: Contact;
  amountSen: string;
  note: string | null;
  source: DraftSource;
  /** On your contacts list (sent to before). False means first-time. */
  saved: boolean;
  expiresAt: string;
}

/**
 * Is a recorded send (worth `sentSen` at today's rate) enough to settle a
 * draft for `draftSen`? 2% slack for the USD rate moving between the build
 * and the record; MYRC is at par so it's exact anyway.
 */
export function draftAmountCovered(draftSen: bigint, sentSen: bigint): boolean {
  return sentSen * 100n >= draftSen * 98n;
}

/** What the person signed, stored on the draft so a reload can check it again. */
export interface DraftSending {
  symbol: "USDC" | "USDT" | "MYRC";
  amountBase: string;
  /** When the server heard about the signature (ISO). */
  at: string;
}

export interface ZekeDraft extends DraftIntent {
  id: string;
  status: "draft" | "approved" | "rejected" | "expired";
  createdAt: string;
  /**
   * The signature of the send the person signed for this draft. Set as soon
   * as they sign, before Solana confirms: from then on the draft is never
   * offered for approval again, so it can't be paid twice.
   */
  txSig?: string | null;
  sending?: DraftSending | null;
}

/**
 * Where a draft is, for the card:
 * - open: waiting for the person to review and approve
 * - sending: signed, waiting for Solana (never offered for approval again)
 * - paid / cancelled / expired: closed
 */
export type DraftPhase = "open" | "sending" | "paid" | "cancelled" | "expired";

export function draftPhase(d: Pick<ZekeDraft, "status" | "expiresAt" | "txSig">, now = Date.now()): DraftPhase {
  if (d.status === "approved") return "paid";
  if (d.status === "rejected") return "cancelled";
  if (d.status === "expired") return "expired";
  // Signed: money may be moving, so this wins over the expiry clock.
  if (d.txSig) return "sending";
  return isExpired(d, now) ? "expired" : "open";
}

/** Only an open draft can be reviewed, built and signed. */
export function canReview(d: Pick<ZekeDraft, "status" | "expiresAt" | "txSig">, now = Date.now()): boolean {
  return draftPhase(d, now) === "open";
}

export type SendingCheck = { ok: true; already: boolean } | { ok: false; code: "closed" | "other_signature"; reason: string };

/**
 * May the server note `signature` as this draft's send? Only while the draft
 * is still a draft (even just past its expiry: the person already signed, so
 * the money may be moving). Saying the same signature twice is fine; a second,
 * different signature never is: that would be paying twice.
 */
export function checkMarkSending(d: Pick<ZekeDraft, "status" | "txSig">, signature: string): SendingCheck {
  if (d.txSig) {
    if (d.txSig === signature) return { ok: true, already: true };
    return { ok: false, code: "other_signature", reason: "This draft is already being paid. Check Recent activity before paying again." };
  }
  if (d.status !== "draft") return { ok: false, code: "closed", reason: `This draft is already ${d.status}.` };
  return { ok: true, already: false };
}

/** A send signed this long ago that Solana still hasn't seen has been dropped. */
export const SENDING_STALE_MS = 5 * 60_000;

export function sendingIsStale(d: Pick<ZekeDraft, "sending">, now = Date.now()): boolean {
  const t = d.sending ? Date.parse(d.sending.at) : NaN;
  return Number.isFinite(t) && now - t >= SENDING_STALE_MS;
}

export type DraftRefusalCode = "not_saved" | "unknown_handle" | "self" | "upload_not_saved";

export type RecipientDecision =
  | { ok: true; to: Contact; saved: boolean }
  | { ok: false; code: DraftRefusalCode; reason: string };

/**
 * Decide who a draft goes to. `resolveHandle` looks up a Splash @handle (the
 * same lookup as /api/handles/[handle]); it is only called for an explicit
 * @handle that isn't already a contact.
 */
export async function decideRecipient(
  intent: Pick<SendIntent, "to" | "toIsHandle">,
  ctx: {
    source: DraftSource;
    self: string;
    contacts: Contact[];
    resolveHandle: (handle: string) => Promise<Contact | null>;
    /** Language for the refusal reasons. */
    lang?: Lang;
  },
): Promise<RecipientDecision> {
  const say = zekeText(ctx.lang ?? "en");
  const saved = ctx.contacts.find((c) => c.handle === intent.to);
  if (saved) {
    if (saved.address === ctx.self) return { ok: false, code: "self", reason: say.self };
    return { ok: true, to: { handle: saved.handle, address: saved.address }, saved: true };
  }
  if (ctx.source === "upload") {
    return { ok: false, code: "upload_not_saved", reason: say.uploadNotSaved(intent.to) };
  }
  if (!intent.toIsHandle) {
    return { ok: false, code: "not_saved", reason: say.notSaved(intent.to) };
  }
  const found = await ctx.resolveHandle(intent.to);
  if (!found) return { ok: false, code: "unknown_handle", reason: say.unknownHandle(intent.to) };
  if (found.address === ctx.self) return { ok: false, code: "self", reason: say.self };
  return { ok: true, to: found, saved: false };
}

export function draftExpiresAt(createdAt: Date): Date {
  return new Date(createdAt.getTime() + DRAFT_TTL_MS);
}

export function isExpired(draft: Pick<DraftIntent, "expiresAt">, now = Date.now()): boolean {
  const t = Date.parse(draft.expiresAt);
  return !Number.isFinite(t) || now >= t;
}

/** Milliseconds until the draft expires, at least 0 (what the card's timer waits). */
export function msUntilExpiry(draft: Pick<DraftIntent, "expiresAt">, now = Date.now()): number {
  const t = Date.parse(draft.expiresAt);
  if (!Number.isFinite(t)) return 0;
  // setTimeout can't wait longer than about 24.8 days; drafts last minutes.
  return Math.min(Math.max(0, t - now), 2 ** 31 - 1);
}

/**
 * Drafts still waiting on the person: status "draft", not past expiry, and
 * not already signed (a signed draft is "sending", never open), oldest first.
 */
export function openDrafts(drafts: ZekeDraft[], now = Date.now()): ZekeDraft[] {
  return drafts
    .filter((d) => draftPhase(d, now) === "open")
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}

/** Whole minutes left, at least 0. */
export function minutesLeft(draft: Pick<DraftIntent, "expiresAt">, now = Date.now()): number {
  return Math.max(0, Math.ceil((Date.parse(draft.expiresAt) - now) / 60_000));
}

/** What the person asked for: typed or transcribed text, or fields picked from an upload. */
export type DraftRequest =
  | { source: "typed" | "voice"; text: string }
  /** `lang` is the language the person last wrote in (an upload has no words of its own). */
  | { source: "upload"; to: string; amountSen: bigint; lang?: Lang };

/** `lang`: the language Zeke answers in (the request's own, see copy.ts). */
export type DraftPlan =
  | { status: "draft"; intent: DraftIntent; lang: Lang }
  | { status: "refused"; code: RefusalCode | DraftRefusalCode; reason: string; lang: Lang };

/**
 * The whole pipeline short of storing: parse (or check the picked fields),
 * apply the recipient rules and the cap, stamp an expiry. Nothing here can
 * move money; the result only ever opens the approve sheet.
 */
export async function planDraft(
  req: DraftRequest,
  ctx: {
    self: string;
    contacts: Contact[];
    resolveHandle: (handle: string) => Promise<Contact | null>;
    capSen: bigint;
    now?: Date;
  },
): Promise<DraftPlan> {
  let intent: SendIntent;
  let lang: Lang;
  if (req.source === "upload") {
    lang = req.lang ?? "en";
    const say = zekeText(lang);
    const h = checkHandle(req.to);
    if (!h.ok) return { status: "refused", code: "recipient", reason: say.pickPerson, lang };
    if (req.amountSen <= 0n) return { status: "refused", code: "amount", reason: say.pickAmount, lang };
    if (req.amountSen > ctx.capSen) {
      return { status: "refused", code: "over_limit", reason: say.overLimit(formatRinggit(ctx.capSen)), lang };
    }
    // Picked from a photo or file: must already be a saved contact.
    intent = { kind: "send", to: h.handle, toIsHandle: false, amountSen: req.amountSen, note: null };
  } else {
    const parsed = parseRequest(req.text, { capSen: ctx.capSen });
    lang = parsed.lang;
    if (!parsed.ok) return { status: "refused", code: parsed.code, reason: parsed.reason, lang };
    intent = parsed.intent;
  }

  const who = await decideRecipient(intent, { source: req.source, self: ctx.self, contacts: ctx.contacts, resolveHandle: ctx.resolveHandle, lang });
  if (!who.ok) return { status: "refused", code: who.code, reason: who.reason, lang };

  const now = ctx.now ?? new Date();
  return {
    status: "draft",
    intent: {
      kind: "send",
      to: who.to,
      amountSen: intent.amountSen.toString(),
      note: intent.note,
      source: req.source,
      saved: who.saved,
      expiresAt: draftExpiresAt(now).toISOString(),
    },
    lang,
  };
}

export interface PersonCandidate {
  /** As printed on the bill. */
  name: string;
  /** A saved contact whose handle matches, or null (not pickable). */
  handle: string | null;
}

/**
 * Match names read from a photo or PDF to your saved contacts. A name matches
 * when it is "@handle" or one of its words equals a contact's handle. Nothing
 * else is pickable: a bill can't introduce a new recipient.
 */
export function matchPeople(names: string[], contacts: Contact[]): PersonCandidate[] {
  const byHandle = new Map(contacts.map((c) => [c.handle, c]));
  return names.map((name) => {
    const words = name.toLowerCase().normalize("NFKC").split(/[\s,.&/]+/).filter(Boolean);
    const hit = words.map((w) => w.replace(/^@/, "")).find((w) => byHandle.has(w));
    return { name, handle: hit ?? null };
  });
}
