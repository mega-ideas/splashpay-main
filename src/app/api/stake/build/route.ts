import { z } from "zod";
import { buildStake } from "@/server/stake";
import { handle, json } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { requireWallet } from "@/server/wallet-auth";
import { ApiError } from "@/server/errors";

const Body = z.object({
  kind: z.enum(["stake", "unstake"]),
  owner: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  amountBase: z.union([z.literal("max"), z.string().regex(/^\d{1,19}$/)]),
});

// Stake (SOL → JupSOL) or unstake (JupSOL → SOL): a Jupiter swap in the
// owner's own wallet, checked and simulated. The user signs it. Only the
// owner (wallet proof) can build one, so the rate limit is per wallet.
export async function POST(req: Request) {
  try {
    const b = Body.parse(await req.json());
    const wallet = requireWallet(req);
    if (wallet !== b.owner) throw new ApiError(403, "You can only move your own money.");
    rateLimit("build", wallet);
    return json(await buildStake({ kind: b.kind, owner: b.owner, amountBase: b.amountBase === "max" ? "max" : BigInt(b.amountBase) }));
  } catch (e) {
    return handle(e);
  }
}
