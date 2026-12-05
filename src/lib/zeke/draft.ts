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

export interface ZekeDraft extends DraftIntent {
  id: string;
  status: "draft" | "approved" | "rejected" | "expired";
  createdAt: string;
}

export type DraftRefusalCode = "not_saved" | "unknown_handle" | "self" | "upload_not_saved";

export type RecipientDecision =
  | { ok: true; to: Contact; saved: boolean }
  | { ok: false; code: DraftRefusalCode; reason: string };

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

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
  },
): Promise<RecipientDecision> {
  const saved = ctx.contacts.find((c) => c.handle === intent.to);
  if (saved) {
    if (saved.address === ctx.self) return { ok: false, code: "self", reason: "That's you." };
    return { ok: true, to: { handle: saved.handle, address: saved.address }, saved: true };
  }
  if (ctx.source === "upload") {
    return {
      ok: false,
      code: "upload_not_saved",
      reason: `Zeke only pays people you've sent to before from a photo or file. To pay @${intent.to}, type their @handle instead.`,
    };
  }
  if (!intent.toIsHandle) {
    return {
      ok: false,
      code: "not_saved",
      reason: `${titleCase(intent.to)} isn't someone you've sent to before. Type their @handle to pay someone new; you'll check their wallet before anything moves.`,
    };
  }
  const found = await ctx.resolveHandle(intent.to);
  if (!found) return { ok: false, code: "unknown_handle", reason: `No Splash user is @${intent.to}.` };
  if (found.address === ctx.self) return { ok: false, code: "self", reason: "That's you." };
  return { ok: true, to: found, saved: false };
}

export function draftExpiresAt(createdAt: Date): Date {
  return new Date(createdAt.getTime() + DRAFT_TTL_MS);
}

export function isExpired(draft: Pick<DraftIntent, "expiresAt">, now = Date.now()): boolean {
  const t = Date.parse(draft.expiresAt);
  return !Number.isFinite(t) || now >= t;
}

/** Whole minutes left, at least 0. */
export function minutesLeft(draft: Pick<DraftIntent, "expiresAt">, now = Date.now()): number {
  return Math.max(0, Math.ceil((Date.parse(draft.expiresAt) - now) / 60_000));
}

/** What the person asked for: typed or transcribed text, or fields picked from an upload. */
export type DraftRequest =
  | { source: "typed" | "voice"; text: string }
  | { source: "upload"; to: string; amountSen: bigint };

export type DraftPlan =
  | { status: "draft"; intent: DraftIntent }
  | { status: "refused"; code: RefusalCode | DraftRefusalCode; reason: string };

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
  if (req.source === "upload") {
    const h = checkHandle(req.to);
    if (!h.ok) return { status: "refused", code: "recipient", reason: "Pick someone from your saved people." };
    if (req.amountSen <= 0n) return { status: "refused", code: "amount", reason: "Pick an amount." };
    if (req.amountSen > ctx.capSen) {
      return { status: "refused", code: "over_limit", reason: `Zeke can draft up to ${formatRinggit(ctx.capSen)} at a time. For more, use Send.` };
    }
    // Picked from a photo or file: must already be a saved contact.
    intent = { kind: "send", to: h.handle, toIsHandle: false, amountSen: req.amountSen, note: null };
  } else {
    const parsed = parseRequest(req.text, { capSen: ctx.capSen });
    if (!parsed.ok) return { status: "refused", code: parsed.code, reason: parsed.reason };
    intent = parsed.intent;
  }

  const who = await decideRecipient(intent, { source: req.source, self: ctx.self, contacts: ctx.contacts, resolveHandle: ctx.resolveHandle });
  if (!who.ok) return { status: "refused", code: who.code, reason: who.reason };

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
