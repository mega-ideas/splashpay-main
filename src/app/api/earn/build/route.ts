import { z } from "zod";
import { buildEarn } from "@/server/lend";
import { handle, json } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { requireWallet } from "@/server/wallet-auth";
import { ApiError } from "@/server/errors";

const Body = z.object({
  kind: z.enum(["deposit", "withdraw"]),
  owner: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  amountBase: z.union([z.literal("max"), z.string().regex(/^\d{1,15}$/)]),
});

// Jupiter Lend deposit / withdraw, checked and simulated. The user signs it.
// A deposit holds its amount against the owner's daily limit, so only the
// owner (wallet proof) can build one.
export async function POST(req: Request) {
  try {
    const b = Body.parse(await req.json());
    const wallet = requireWallet(req);
    if (wallet !== b.owner) throw new ApiError(403, "You can only move your own money.");
    rateLimit("build", wallet);
    return json(await buildEarn({ kind: b.kind, owner: b.owner, amountBase: b.amountBase === "max" ? "max" : BigInt(b.amountBase) }));
  } catch (e) {
    return handle(e);
  }
}
