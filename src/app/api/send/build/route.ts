import { z } from "zod";
import { buildSend } from "@/server/send";
import { handle, json } from "@/server/http";

const Body = z.object({
  from: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  to: z.string().min(1).max(40),
  symbol: z.enum(["USDC", "USDT", "MYRC"]),
  amountSen: z.string().regex(/^\d{1,9}$/),
});

// Build and simulate a send. The browser signs the returned transaction.
export async function POST(req: Request) {
  try {
    const b = Body.parse(await req.json());
    return json(await buildSend({ from: b.from, toHandle: b.to, symbol: b.symbol, amountSen: BigInt(b.amountSen) }));
  } catch (e) {
    return handle(e);
  }
}
