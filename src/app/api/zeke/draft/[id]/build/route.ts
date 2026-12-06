import { z } from "zod";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";
import { assertZekeOn } from "@/server/zeke/config";
import { buildDraftSend } from "@/server/zeke/drafts";

const Body = z.object({ symbol: z.enum(["USDC", "USDT", "MYRC"]) }).strict();

// Build and simulate the send for one of your open drafts, from the draft's
// own recipient and amount. A draft that's already signed, closed or expired
// is refused (409), so a draft can't be paid twice.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertZekeOn();
    const wallet = requireWallet(req);
    const { id } = await ctx.params;
    if (!/^zd_[a-z0-9]{20}$/.test(id)) return json({ error: "No such draft." }, { status: 404 });
    const b = Body.parse(await req.json());
    return json(await buildDraftSend(wallet, id, b.symbol));
  } catch (e) {
    return handle(e);
  }
}
