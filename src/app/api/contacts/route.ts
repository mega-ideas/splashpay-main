import { z } from "zod";
import { listContacts, provenFor, saveContact } from "@/server/contacts";
import { handle, json } from "@/server/http";
import { ADDRESS_RE, requireWallet } from "@/server/wallet-auth";

// Splash users this wallet has sent to (public on-chain anyway). With a
// wallet proof for the same wallet, also the contacts the user saved.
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

const Body = z.object({
  handle: z.string().min(1).max(32),
  /** The user ticked "I checked it's really them" for a first-time or lookalike recipient. */
  acknowledged: z.boolean().optional(),
});

// Save @handle as a contact. Wallet proof required: who you save is private.
export async function POST(req: Request) {
  try {
    const wallet = requireWallet(req);
    const b = Body.parse(await req.json());
    return json({ contact: await saveContact(wallet, { handle: b.handle, acknowledged: b.acknowledged ?? false }) }, { status: 201 });
  } catch (e) {
    return handle(e);
  }
}
