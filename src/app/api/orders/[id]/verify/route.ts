import { z } from "zod";
import { SIGNATURE_RE, verifyOrder } from "@/server/orders";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { ApiError } from "@/server/errors";

const Body = z.object({ signature: z.string().regex(SIGNATURE_RE).optional() });

// Anyone with the order id can ask for its status (the receipt page polls
// this). Reporting a signature needs the payer's wallet proof, and the
// signature is kept as unproven until it checks out on Solana.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    if (!/^ord_[a-z0-9]{1,40}$/.test(id)) throw new ApiError(404, "Order not found.");
    rateLimit("verify", `${clientKey(req)}:${id}`);
    const { signature } = Body.parse(await req.json().catch(() => ({})));
    const report = signature ? { signature, wallet: requireWallet(req) } : undefined;
    return json(await verifyOrder(id, report));
  } catch (e) {
    return handle(e);
  }
}
