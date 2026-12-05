import { checkRecipient, provenFor } from "@/server/contacts";
import { handle, json } from "@/server/http";
import { ADDRESS_RE } from "@/server/wallet-auth";

// Address-poisoning guard for a recipient: ?wallet=<me>&handle=<them>.
// Says whether they're new to this wallet or look like someone already known.
// Saved contacts count only with a wallet proof for the same wallet.
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const wallet = url.searchParams.get("wallet") ?? "";
    const h = url.searchParams.get("handle") ?? "";
    if (!ADDRESS_RE.test(wallet)) return json({ error: "Bad address." }, { status: 400 });
    if (!h) return json({ error: "Enter a handle." }, { status: 400 });
    return json(await checkRecipient(wallet, h, provenFor(req, wallet)));
  } catch (e) {
    return handle(e);
  }
}
