import { listQuerySchema } from "@/lib/market";
import { getMarketList } from "@/server/market";
import { handle, json } from "@/server/http";

// Market lists (spec P1): ?segment=top|stocks|stable&vs=myr|usd|idr|sgd|php|thb.
// Prices from CoinGecko, display only, with "Price data by CoinGecko" on screen.
export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams;
    const { segment, vs } = listQuerySchema.parse({
      segment: q.get("segment") ?? undefined,
      vs: q.get("vs") ?? undefined,
    });
    return json(await getMarketList(segment, vs));
  } catch (e) {
    return handle(e);
  }
}
