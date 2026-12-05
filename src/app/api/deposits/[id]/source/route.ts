import { z } from "zod";
import { declareSource } from "@/server/deposits";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";
import { DECLARABLE } from "@/lib/deposits/status";

const Body = z.object({ kind: z.enum(DECLARABLE) });

// "Where did this come from?" for a deposit from a wallet Splash doesn't know.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const wallet = requireWallet(req);
    const { id } = await ctx.params;
    if (!/^dep_[a-z0-9]{1,40}$/.test(id)) return json({ error: "We couldn't find that deposit." }, { status: 404 });
    const b = Body.parse(await req.json());
    await declareSource(wallet, id, b.kind);
    return json({ ok: true });
  } catch (e) {
    return handle(e);
  }
}
