import { contactsOf } from "@/server/send";
import { handle, json } from "@/server/http";
import { ADDRESS_RE } from "@/server/wallet-auth";

// Splash users this wallet has sent to (public on-chain anyway).
export async function GET(req: Request) {
  try {
    const wallet = new URL(req.url).searchParams.get("wallet") ?? "";
    if (!ADDRESS_RE.test(wallet)) return json({ error: "Bad address." }, { status: 400 });
    return json({ items: await contactsOf(wallet) });
  } catch (e) {
    return handle(e);
  }
}
