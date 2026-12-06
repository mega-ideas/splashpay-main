import { z } from "zod";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";
import { closeDraft, markDraftSending } from "@/server/zeke/drafts";

const SIG = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/);

const Body = z.union([
  z.object({ status: z.literal("approved"), signature: SIG }).strict(),
  // `failed`: the signed send didn't go through on Solana (Zeke says so in the chat).
  z.object({ status: z.literal("rejected"), failed: z.literal(true).optional() }).strict(),
  // Signed, not yet confirmed: the draft is "sending" and can't be paid again.
  z
    .object({
      action: z.literal("sending"),
      signature: SIG,
      symbol: z.enum(["USDC", "USDT", "MYRC"]),
      amountBase: z.string().regex(/^\d{1,20}$/),
    })
    .strict(),
]);

// Change a draft: note the signature as soon as it's signed ("sending"),
// approve once its send is recorded, or reject (cancel).
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const wallet = requireWallet(req);
    const { id } = await ctx.params;
    if (!/^zd_[a-z0-9]{20}$/.test(id)) return json({ error: "No such draft." }, { status: 404 });
    const b = Body.parse(await req.json());
    if ("action" in b) {
      return json({ draft: await markDraftSending(wallet, id, b.signature, { symbol: b.symbol, amountBase: b.amountBase }) });
    }
    if (b.status === "approved") return json({ draft: await closeDraft(wallet, id, "approved", b.signature) });
    return json({ draft: await closeDraft(wallet, id, "rejected", undefined, { failed: b.failed === true }) });
  } catch (e) {
    return handle(e);
  }
}
