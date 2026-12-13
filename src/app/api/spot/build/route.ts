import { z } from "zod";
import { buildSpot } from "@/server/spot";
import { handle, json } from "@/server/http";
import { SPOT_MAX_SEN, SPOT_MIN_SEN } from "@/lib/spot";

const Body = z.object({
  owner: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  mint: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  side: z.enum(["buy", "sell"]),
  amountSen: z.number().int().min(Number(SPOT_MIN_SEN)).max(Number(SPOT_MAX_SEN)),
});

// Build and simulate the user's own Jupiter swap between USDC and a coin,
// with the proceeds landing in the user's own account. The browser signs the
// returned transaction; this server never holds a key that could.
export async function POST(req: Request) {
  try {
    const b = Body.parse(await req.json());
    return json(await buildSpot(b.owner, b.mint, b.side, BigInt(b.amountSen)));
  } catch (e) {
    return handle(e);
  }
}
