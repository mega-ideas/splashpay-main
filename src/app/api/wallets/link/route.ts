import { createLinkRequest } from "@/server/link-wallet";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";

// Start linking a wallet: a one-time code (10 minutes) for this Splash account.
export async function POST(req: Request) {
  try {
    const wallet = requireWallet(req);
    return json(await createLinkRequest(wallet), { status: 201 });
  } catch (e) {
    return handle(e);
  }
}
