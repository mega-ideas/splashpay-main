import { getTransfer, privateReceipt, publicReceipt } from "@/server/send-receipt";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";
import { WALLET_PROOF_HEADER } from "@/lib/wallet-proof";

// A sent receipt. Without a wallet proof: only what the chain shows. With a
// proof from the sender or the receiver: also the @handles and how it was
// sent ("Drafted by Zeke"). Anyone else's proof gets the public part only.
export async function GET(req: Request, ctx: { params: Promise<{ transferId: string }> }) {
  try {
    const { transferId } = await ctx.params;
    const t = await getTransfer(transferId);
    if (!t) return json({ error: "No receipt with that id." }, { status: 404 });
    // A bad or expired proof is a 401, so the app can ask the wallet again.
    const wallet = req.headers.get(WALLET_PROOF_HEADER) ? requireWallet(req) : null;
    const mine = wallet ? await privateReceipt(t, wallet) : null;
    return json({ receipt: publicReceipt(t), private: mine });
  } catch (e) {
    return handle(e);
  }
}
