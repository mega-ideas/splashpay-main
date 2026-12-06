import { z } from "zod";
import { recordSend } from "@/server/send";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";
import { ApiError } from "@/server/errors";

const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const Body = z.object({
  signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/),
  from: z.string().regex(ADDRESS),
  to: z.string().min(1).max(40),
  /** The wallet the send was built for (the handle may have moved since). */
  toAddress: z.string().regex(ADDRESS).optional(),
  symbol: z.enum(["USDC", "USDT", "MYRC"]),
  amountBase: z.string().regex(/^\d{1,20}$/),
  draftId: z.string().min(1).max(64).optional(),
});

// Record a send once the chain shows it moved the right amount to the right
// wallet. Only the sender can record it (wallet proof): recording closes
// their Zeke draft and counts toward their daily limit.
export async function POST(req: Request) {
  try {
    const b = Body.parse(await req.json());
    if (requireWallet(req) !== b.from) throw new ApiError(403, "You can only record your own sends.");
    const r = await recordSend({
      signature: b.signature,
      from: b.from,
      toHandle: b.to,
      toAddress: b.toAddress,
      symbol: b.symbol,
      amountBase: BigInt(b.amountBase),
      draftId: b.draftId,
    });
    return json(r, { status: r.status === "pending" ? 202 : 200 });
  } catch (e) {
    return handle(e);
  }
}
