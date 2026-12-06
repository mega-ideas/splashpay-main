import { z } from "zod";
import { recordSend } from "@/server/send";
import { handle, json } from "@/server/http";

const Body = z.object({
  signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/),
  from: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  to: z.string().min(1).max(40),
  symbol: z.enum(["USDC", "USDT", "MYRC"]),
  amountBase: z.string().regex(/^\d{1,20}$/),
  draftId: z.string().min(1).max(64).optional(),
});

// Record a send once the chain shows it moved the right amount to the right wallet.
export async function POST(req: Request) {
  try {
    const b = Body.parse(await req.json());
    const r = await recordSend({ signature: b.signature, from: b.from, toHandle: b.to, symbol: b.symbol, amountBase: BigInt(b.amountBase), draftId: b.draftId });
    return json(r, { status: r.status === "pending" ? 202 : 200 });
  } catch (e) {
    return handle(e);
  }
}
