import { handleOf } from "@/server/send";
import { handle, json } from "@/server/http";
import { ADDRESS_RE } from "@/server/wallet-auth";

// Public profile for a wallet: just the @handle, if one is claimed.
export async function GET(req: Request) {
  try {
    const wallet = new URL(req.url).searchParams.get("wallet") ?? "";
    if (!ADDRESS_RE.test(wallet)) return json({ error: "Bad address." }, { status: 400 });
    return json({ wallet, handle: await handleOf(wallet) });
  } catch (e) {
    return handle(e);
  }
}
