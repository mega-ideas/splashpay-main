import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";
import { assertZekeOn } from "@/server/zeke/config";
import { listChat } from "@/server/zeke/drafts";
import { clearMessages } from "@/server/zeke/messages";

// The signed-in wallet's Zeke chat (latest 50, oldest first), so it survives
// a reload. Text only. Gated by the x-wallet-proof header like the drafts.
export async function GET(req: Request) {
  try {
    assertZekeOn();
    const wallet = requireWallet(req);
    return json({ items: await listChat(wallet) });
  } catch (e) {
    return handle(e);
  }
}

// Clear chat: deletes the messages only. Drafts and payments stay.
export async function DELETE(req: Request) {
  try {
    assertZekeOn();
    const wallet = requireWallet(req);
    return json({ cleared: await clearMessages(wallet) });
  } catch (e) {
    return handle(e);
  }
}
