import { lookupHandle } from "@/server/send";
import { handle, json } from "@/server/http";

// @handle -> wallet address. Only handles people chose to claim.
export async function GET(_req: Request, ctx: { params: Promise<{ handle: string }> }) {
  try {
    const { handle: h } = await ctx.params;
    const found = await lookupHandle(decodeURIComponent(h));
    if (!found) return json({ error: "No Splashz user with that handle." }, { status: 404 });
    return json(found);
  } catch (e) {
    return handle(e);
  }
}
