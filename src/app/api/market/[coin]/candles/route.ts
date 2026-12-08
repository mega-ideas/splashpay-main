import { candleQuerySchema } from "@/lib/market";
import { getCandles } from "@/server/market";
import { handle, json } from "@/server/http";

// Candles with volume for the coin chart: ?vs=myr|usd|idr|sgd|php|thb&range=1D|7D|1M|3M|1Y|MAX
// (the old 24H still works and means 1D). Display only, from CoinGecko.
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
    const { id, vs, range } = candleQuerySchema.parse({
      id: safeDecode(coin),
      vs: q.get("vs") ?? undefined,
      range: q.get("range") ?? undefined,
    });
    return json(await getCandles(id, vs, range));
  } catch (e) {
    return handle(e);
  }
}
