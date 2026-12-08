import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { savedContacts } from "@/server/db/schema";
import { ApiError } from "@/server/errors";
import { contactsOf, lookupHandle } from "@/server/send";
import { ensureUser, requireWallet } from "@/server/wallet-auth";
import { WALLET_PROOF_HEADER } from "@/lib/wallet-proof";
import { normalizeHandle } from "@/lib/handles";
import { checkNickname } from "@/lib/nickname";
import { addressesLookAlike } from "@/lib/lookalike";

// Recipients (spec 3, 5.4). Two kinds of Splash contact:
// - people this wallet has sent to (from transfers; public on-chain anyway);
// - people the user saved on purpose, with the wallet address pinned at save
//   time, so a handle that later points somewhere else is caught.
// Saved contacts are private: listing or adding them needs a wallet proof.
//
// Address-poisoning guard: a first-time recipient gets a warning, and so does
// one whose handle or address looks like someone already known.

export interface Contact {
  handle: string;
  address: string;
}

export interface ContactView extends Contact {
  /** The user's own name for a saved contact ("Mak"); private to them. */
  nickname: string | null;
  /** True if the user saved this contact; false if it only comes from past sends. */
  saved: boolean;
  /** True if the user has sent to this wallet before. */
  sentBefore: boolean;
}

export interface RecipientAssessment {
  isMe: boolean;
  /** Never sent to and never saved: show the first-time warning. */
  firstTime: boolean;
  /** A known contact whose handle or address looks like this one but isn't it. */
  lookalike: Contact | null;
  /** A saved contact with this handle, pinned to a different wallet. */
  handleMoved: Contact | null;
}

// Characters people (and scammers) swap for each other in handles.
const CONFUSABLE: Record<string, string> = { "0": "o", "1": "l", i: "l", "5": "s", "3": "e", "8": "b", _: "" };
const skeleton = (h: string) => [...normalizeHandle(h)].map((c) => CONFUSABLE[c] ?? c).join("");

/** Levenshtein distance, stopping early once it passes `max`. */
function distance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length]!;
}

// Same first or last 4 characters: the shape address-poisoning fakes (shared with Cash out).
export { addressesLookAlike };

export function handlesLookAlike(a: string, b: string): boolean {
  const x = normalizeHandle(a);
  const y = normalizeHandle(b);
  if (x === y) return false;
  if (skeleton(x) === skeleton(y)) return true;
  return Math.min(x.length, y.length) >= 5 && distance(x, y, 1) <= 1;
}

/** Pure check behind the add-recipient warnings and the save guard. */
export function assessRecipient(candidate: Contact, known: readonly Contact[], me: string): RecipientAssessment {
  const handle = normalizeHandle(candidate.handle);
  const isMe = candidate.address === me;
  const sameWallet = known.some((k) => k.address === candidate.address);
  const handleMoved = known.find((k) => normalizeHandle(k.handle) === handle && k.address !== candidate.address) ?? null;
  const lookalike =
    known.find(
      (k) => k.address !== candidate.address && (addressesLookAlike(k.address, candidate.address) || handlesLookAlike(k.handle, handle)),
    ) ?? null;
  return {
    isMe,
    firstTime: !isMe && !sameWallet,
    lookalike: lookalike ? { handle: normalizeHandle(lookalike.handle), address: lookalike.address } : null,
    handleMoved: handleMoved ? { handle: normalizeHandle(handleMoved.handle), address: handleMoved.address } : null,
  };
}

/** True if this request carries a valid wallet proof for `wallet`. */
export function provenFor(req: Request, wallet: string): boolean {
  if (!req.headers.get(WALLET_PROOF_HEADER)) return false;
  try {
    return requireWallet(req) === wallet;
  } catch {
    return false;
  }
}

/** Contacts the user saved, newest first. */
export async function savedContactsOf(wallet: string): Promise<Array<Contact & { nickname: string | null }>> {
  const user = await ensureUser(wallet);
  const db = await getDb();
  return db
    .select({ handle: savedContacts.handle, address: savedContacts.address, nickname: savedContacts.nickname })
    .from(savedContacts)
    .where(eq(savedContacts.userId, user.id))
    .orderBy(desc(savedContacts.createdAt))
    .limit(100);
}

/** Saved contacts (if `includeSaved`) first, then people sent to, one row per wallet. */
export async function listContacts(wallet: string, includeSaved: boolean): Promise<ContactView[]> {
  const [sent, saved] = await Promise.all([contactsOf(wallet, 20), includeSaved ? savedContactsOf(wallet) : Promise.resolve([])]);
  const sentAddrs = new Set(sent.map((s) => s.address));
  const out: ContactView[] = [];
  const seen = new Set<string>();
  for (const c of saved) {
    if (seen.has(c.address)) continue;
    seen.add(c.address);
    out.push({ handle: c.handle, address: c.address, nickname: c.nickname ?? null, saved: true, sentBefore: sentAddrs.has(c.address) });
  }
  for (const c of sent) {
    if (seen.has(c.address)) continue;
    seen.add(c.address);
    out.push({ ...c, nickname: null, saved: false, sentBefore: true });
  }
  return out;
}

/** Everyone this wallet knows: saved contacts first, then people it sent to. */
export async function knownTo(wallet: string, includeSaved: boolean): Promise<Contact[]> {
  const [sent, saved] = await Promise.all([contactsOf(wallet, 50), includeSaved ? savedContactsOf(wallet) : Promise.resolve([])]);
  return [...saved.map((c) => ({ handle: c.handle, address: c.address })), ...sent];
}

/** A nickname from the API, cleaned, or a 400 with the reason. */
export function nicknameOrThrow(input: string | null | undefined): string | null {
  const c = checkNickname(input);
  if (!c.ok) throw new ApiError(400, c.reason);
  return c.nickname;
}

/** Look up @handle and say whether it needs the first-time or lookalike warning. */
export async function checkRecipient(wallet: string, handle: string, includeSaved: boolean): Promise<Contact & RecipientAssessment> {
  const found = await lookupHandle(handle);
  if (!found) throw new ApiError(404, "No Splashz user with that handle.");
  return { ...found, ...assessRecipient(found, await knownTo(wallet, includeSaved), wallet) };
}

/**
 * Save @handle as a contact, pinned to the wallet it points to now. A
 * first-time or lookalike recipient must be acknowledged by the user first.
 */
export async function saveContact(
  wallet: string,
  input: { handle: string; acknowledged: boolean; /** undefined keeps the current one; null clears it. */ nickname?: string | null },
): Promise<ContactView> {
  const nickname = input.nickname === undefined ? undefined : nicknameOrThrow(input.nickname);
  const found = await lookupHandle(input.handle);
  if (!found) throw new ApiError(404, "No Splashz user with that handle.");
  if (found.address === wallet) throw new ApiError(400, "That's you.");
  const check = assessRecipient(found, await knownTo(wallet, true), wallet);
  if ((check.firstTime || check.lookalike || check.handleMoved) && !input.acknowledged) {
    throw new ApiError(409, `Check that @${found.handle} is really who you mean, then tick the box.`);
  }
  const user = await ensureUser(wallet);
  const db = await getDb();
  await db
    .insert(savedContacts)
    .values({
      id: `ct_${randomUUID().replace(/-/g, "").slice(0, 20)}`,
      userId: user.id,
      handle: found.handle,
      address: found.address,
      nickname: nickname ?? null,
    })
    .onConflictDoUpdate({
      target: [savedContacts.userId, savedContacts.address],
      set: nickname === undefined ? { handle: found.handle } : { handle: found.handle, nickname },
    });
  const row = await db
    .select({ nickname: savedContacts.nickname })
    .from(savedContacts)
    .where(and(eq(savedContacts.userId, user.id), eq(savedContacts.address, found.address)))
    .limit(1);
  const sent = await contactsOf(wallet, 50);
  return { ...found, nickname: row[0]?.nickname ?? null, saved: true, sentBefore: sent.some((s) => s.address === found.address) };
}

/** Rename (or un-name, with null) a contact the user saved. */
export async function renameContact(wallet: string, address: string, input: string | null): Promise<{ address: string; nickname: string | null }> {
  const nickname = nicknameOrThrow(input);
  const user = await ensureUser(wallet);
  const db = await getDb();
  const updated = await db
    .update(savedContacts)
    .set({ nickname })
    .where(and(eq(savedContacts.userId, user.id), eq(savedContacts.address, address)))
    .returning({ address: savedContacts.address, nickname: savedContacts.nickname });
  if (!updated[0]) throw new ApiError(404, "Save this recipient first, then you can name them.");
  return { address: updated[0].address, nickname: updated[0].nickname };
}
