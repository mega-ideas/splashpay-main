import { coinQuerySchema } from "@/lib/market";
import { getCoinDetail } from "@/server/market";
import { handle, json } from "@/server/http";

// One coin for Market detail: ?vs=myr|usd|idr|sgd|php|thb. Price, key stats, profile and
// where to buy. Candles for a range come from ./candles.
// The id is checked against CoinGecko's id format before it goes in a path.
function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export async function GET(req: Request, ctx: { params: Promise<{ coin: string }> }) {
  try {
    const { coin } = await ctx.params;
    const q = new URL(req.url).searchParams;
    const { id, vs } = coinQuerySchema.parse({
      id: safeDecode(coin),
      vs: q.get("vs") ?? undefined,
      // Older callers still send a range; it's checked, then not needed here.
      range: q.get("range") ?? undefined,
    });
    return json(await getCoinDetail(id, vs));
  } catch (e) {
    return handle(e);
  }
}
