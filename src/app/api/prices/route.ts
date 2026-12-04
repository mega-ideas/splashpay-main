import { getFx, getMarkets } from "@/server/coingecko";
import { handle, json } from "@/server/http";

// Rates and coin images for the UI. Images load from CoinGecko at runtime
// (no bundled logos); every screen that shows them credits CoinGecko.

export async function GET() {
  try {
    const [fx, markets] = await Promise.all([getFx(), getMarkets(["usd-coin", "tether", "solana"]).catch(() => null)]);
    return json({
      myrPerUsdc: fx.myrPerUsdc.toString(),
      myrPerUsdt: fx.myrPerUsdt.toString(),
      asOf: fx.asOf.toISOString(),
      stale: fx.stale,
      images: Object.fromEntries((markets?.value ?? []).map((c) => [c.symbol.toUpperCase(), c.image])),
      source: "CoinGecko",
    });
  } catch (e) {
    return handle(e);
  }
}
