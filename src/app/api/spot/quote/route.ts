import { z } from "zod";
import { spotPreview } from "@/server/spot";
import { handle, json } from "@/server/http";
import { SPOT_MAX_SEN, SPOT_MIN_SEN } from "@/lib/spot";

const Body = z.object({
  mint: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  side: z.enum(["buy", "sell"]),
  // Money is an integer number of sen, never a float. The bounds are the
  // same ones src/lib/spot.ts enforces; checking here too means a bad amount
  // is refused before any upstream call is made.
  amountSen: z.number().int().min(Number(SPOT_MIN_SEN)).max(Number(SPOT_MAX_SEN)),
});

// Price a trade without building anything. Nothing here can move money: it
// reads CoinGecko and asks Jupiter what a swap would return.
export async function POST(req: Request) {
  try {
    const b = Body.parse(await req.json());
    return json(await spotPreview(b.mint, b.side, BigInt(b.amountSen)));
  } catch (e) {
    return handle(e);
  }
}
