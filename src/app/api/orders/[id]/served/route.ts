import { z } from "zod";
import { markServed } from "@/server/orders";
import { decodeProof, verifyOwnerProof } from "@/lib/owner-auth";
import { publicConfig } from "@/lib/config";
import { handle, json } from "@/server/http";

// The café marks an order served. Owner only, with the same signed message
// as the orders feed (x-owner-proof). The demo shop is open in judge mode,
// like its feed.

const Body = z.object({ proof: z.string().max(2000).optional() });

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    if (!/^ord_[a-z0-9]{1,40}$/.test(id)) return json({ error: "Order not found." }, { status: 404 });
    const body = Body.parse(await req.json().catch(() => ({})));
    const proof = decodeProof(req.headers.get("x-owner-proof") ?? body.proof ?? "");
    const order = await markServed(
      id,
      (shop) =>
        (shop.isDemo && publicConfig.judgeMode) ||
        Boolean(proof && shop.walletAddress && verifyOwnerProof(proof, shop.slug, shop.walletAddress)),
    );
    return json({ order });
  } catch (e) {
    return handle(e);
  }
}
