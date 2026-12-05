import { z } from "zod";
import { buildConvert } from "@/server/convert";
import { handle, json } from "@/server/http";

const Body = z.object({
  owner: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  mint: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
});

// Build and simulate a Jupiter swap of the whole holding to USDC, into the
// owner's own USDC account. The browser signs the returned transaction.
export async function POST(req: Request) {
  try {
    const b = Body.parse(await req.json());
    return json(await buildConvert(b.owner, b.mint));
  } catch (e) {
    return handle(e);
  }
}
