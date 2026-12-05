import { z } from "zod";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";
import { closeDraft } from "@/server/zeke/drafts";

const Body = z.discriminatedUnion("status", [
  z.object({ status: z.literal("approved"), signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/) }).strict(),
  z.object({ status: z.literal("rejected") }).strict(),
]);

// Close a draft: approved once its send is recorded, or rejected (cancelled).
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const wallet = requireWallet(req);
    const { id } = await ctx.params;
    if (!/^zd_[a-z0-9]{20}$/.test(id)) return json({ error: "No such draft." }, { status: 404 });
    const b = Body.parse(await req.json());
    return json({ draft: await closeDraft(wallet, id, b.status, b.status === "approved" ? b.signature : undefined) });
  } catch (e) {
    return handle(e);
  }
}
