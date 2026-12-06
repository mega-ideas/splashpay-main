import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";
import { assertZekeOn } from "@/server/zeke/config";
import { listDraftsForScreen } from "@/server/zeke/drafts";

// The signed-in wallet's open, unexpired drafts (`items`), plus drafts it
// already signed that Solana hasn't confirmed yet (`sending`), so the Zeke
// screen can show them again after a reload. The wallet comes from the
// x-wallet-proof header, like every other Zeke route: nobody can list
// someone else's drafts.
export async function GET(req: Request) {
  try {
    assertZekeOn();
    const wallet = requireWallet(req);
    const { open, sending } = await listDraftsForScreen(wallet);
    return json({ items: open, sending });
  } catch (e) {
    return handle(e);
  }
}
