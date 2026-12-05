import { listLinked } from "@/server/link-wallet";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";

// Wallets you've linked to your Splash account. Needs the wallet proof header.
export async function GET(req: Request) {
  try {
    const wallet = requireWallet(req);
    return json({ items: await listLinked(wallet) });
  } catch (e) {
    return handle(e);
  }
}
