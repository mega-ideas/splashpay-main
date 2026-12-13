import { parseVs } from "@/lib/market";
import { featureOn } from "@/server/flags";
import { getPerps } from "@/server/perps";
import { handle, json } from "@/server/http";

// Jupiter Perps market data: ?vs=myr|usd|idr|sgd|php|thb.
//
// On-chain open interest, utilisation and borrow rate from the Perpetuals
// program's custody accounts, with CoinGecko prices beside them. Display only:
// Splashz places no perpetual trades. Behind PERPS_ENABLED, so with the flag
// off the route does not exist at all.
export async function GET(req: Request) {
  try {
    // A plain 404, not notFound(): a route handler is not a page, and an
    // API that answers "this does not exist" should say so in its status.
    if (!featureOn("perps")) return new Response(null, { status: 404 });
    const vs = parseVs(new URL(req.url).searchParams.get("vs"));
    return json(await getPerps(vs));
  } catch (e) {
    return handle(e);
  }
}
