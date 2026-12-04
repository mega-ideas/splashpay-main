import { z } from "zod";
import { markPending, verifyOrder } from "@/server/orders";
import { handle, json } from "@/server/http";

const Body = z.object({ signature: z.string().max(100).optional() });

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const { signature } = Body.parse(await req.json().catch(() => ({})));
    if (signature) await markPending(id, signature);
    return json(await verifyOrder(id, signature));
  } catch (e) {
    return handle(e);
  }
}
