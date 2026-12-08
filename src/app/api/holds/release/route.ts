import { z } from "zod";
import { handle } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";
import { releaseOwnHold } from "@/server/spend";

const Body = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/) });

// The approve sheet was closed without signing: the amount set aside against
// today's limit goes back. Only the wallet's own, unrecorded hold.
export async function POST(req: Request) {
  try {
    const { id } = Body.parse(await req.json());
    const wallet = requireWallet(req);
    await releaseOwnHold(wallet, id);
    return new Response(null, { status: 204 });
  } catch (e) {
    return handle(e);
  }
}
