import { z } from "zod";
import { completeLink, getLinkRequest } from "@/server/link-wallet";
import { handle, json } from "@/server/http";

const Body = z.object({
  address: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  issuedAt: z.string().max(40),
  signature: z.string().min(80).max(120),
  kind: z.enum(["phantom", "metamask", "binance_web3"]),
});

// The link page opened inside the wallet's own browser. The one-time code is
// the only credential: it names the Splash account the wallet will be linked
// to, and the wallet's signature over it proves the wallet is the user's.

export async function GET(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await ctx.params;
    return json(await getLinkRequest(code));
  } catch (e) {
    return handle(e);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await ctx.params;
    const b = Body.parse(await req.json());
    return json(await completeLink(code, b));
  } catch (e) {
    return handle(e);
  }
}
