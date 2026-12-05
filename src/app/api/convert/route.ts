import { listConvertOffers } from "@/server/convert";
import { handle, json } from "@/server/http";
import { ADDRESS_RE } from "@/server/wallet-auth";

// Other tokens in the wallet that Splash can offer to convert to USDC.
export async function GET(req: Request) {
  try {
    const owner = new URL(req.url).searchParams.get("owner") ?? "";
    if (!ADDRESS_RE.test(owner)) return json({ error: "Bad address." }, { status: 400 });
    return json(await listConvertOffers(owner));
  } catch (e) {
    return handle(e);
  }
}
