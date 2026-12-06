import { z } from "zod";
import { profileOf, setDisplayName } from "@/server/profile";
import { handle, json } from "@/server/http";
import { ADDRESS_RE, requireWallet } from "@/server/wallet-auth";

// Public profile for a wallet: the @handle and display name, if set.
export async function GET(req: Request) {
  try {
    const wallet = new URL(req.url).searchParams.get("wallet") ?? "";
    if (!ADDRESS_RE.test(wallet)) return json({ error: "Bad address." }, { status: 400 });
    return json({ wallet, ...(await profileOf(wallet)) });
  } catch (e) {
    return handle(e);
  }
}

// Loose on length here; src/lib/display-name.ts gives the real reason.
const Patch = z.object({ displayName: z.string().max(400) });

// Change your display name. Needs the wallet proof header.
export async function PATCH(req: Request) {
  try {
    const wallet = requireWallet(req);
    const body = Patch.parse(await req.json());
    return json({ wallet, ...(await setDisplayName(wallet, body.displayName)) });
  } catch (e) {
    return handle(e);
  }
}
