import { z } from "zod";
import { listContacts, provenFor, renameContact, saveContact } from "@/server/contacts";
import { handle, json } from "@/server/http";
import { ADDRESS_RE, requireWallet } from "@/server/wallet-auth";
import { checkNickname } from "@/lib/nickname";

// Splash users this wallet has sent to (public on-chain anyway). With a
// wallet proof for the same wallet, also the contacts the user saved, with
// their nicknames.
export async function GET(req: Request) {
  try {
    const wallet = new URL(req.url).searchParams.get("wallet") ?? "";
    if (!ADDRESS_RE.test(wallet)) return json({ error: "Bad address." }, { status: 400 });
    const includeSaved = provenFor(req, wallet);
    return json({ items: await listContacts(wallet, includeSaved), includesSaved: includeSaved });
  } catch (e) {
    return handle(e);
  }
}

/** Optional nickname: trimmed, at most 40 characters, no control characters; "" or null clears it. */
const Nickname = z
  .string()
  .max(200)
  .nullable()
  .transform((v, ctx) => {
    const c = checkNickname(v);
    if (!c.ok) {
      ctx.addIssue({ code: "custom", message: c.reason });
      return z.NEVER;
    }
    return c.nickname;
  });

const SaveBody = z.object({
  handle: z.string().min(1).max(32),
  /** The user ticked "I checked it's really them" for a first-time or lookalike recipient. */
  acknowledged: z.boolean().optional(),
  nickname: Nickname.optional(),
});

const RenameBody = z.object({
  address: z.string().regex(ADDRESS_RE),
  nickname: Nickname,
});

/** Zod's own message for a nickname problem ("Keep it to 40 characters."), else a plain 400. */
function badBody(error: z.ZodError): Response {
  const nick = error.issues.find((i) => i.path[0] === "nickname" && i.code === "custom");
  return json({ error: nick?.message ?? "Bad request." }, { status: 400 });
}

// Save @handle as a contact. Wallet proof required: who you save is private.
export async function POST(req: Request) {
  try {
    const wallet = requireWallet(req);
    const b = SaveBody.safeParse(await req.json());
    if (!b.success) return badBody(b.error);
    const contact = await saveContact(wallet, { handle: b.data.handle, acknowledged: b.data.acknowledged ?? false, nickname: b.data.nickname });
    return json({ contact }, { status: 201 });
  } catch (e) {
    return handle(e);
  }
}

// Rename a saved contact (null or "" removes the nickname). Wallet proof required.
export async function PATCH(req: Request) {
  try {
    const wallet = requireWallet(req);
    const b = RenameBody.safeParse(await req.json());
    if (!b.success) return badBody(b.error);
    return json({ contact: await renameContact(wallet, b.data.address, b.data.nickname) });
  } catch (e) {
    return handle(e);
  }
}
