import { getPegCheck } from "@/server/peg";
import { handle, json } from "@/server/http";

// Peg check for MYRC, USDC or USDT: ?symbol=MYRC. Public market data from
// CoinGecko; when it can't load, the answer says "unavailable" and why.
export async function GET(req: Request) {
  try {
    const symbol = new URL(req.url).searchParams.get("symbol") ?? "";
    return json(await getPegCheck(symbol));
  } catch (e) {
    return handle(e);
  }
}
