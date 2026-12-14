import { getFiatRates } from "@/server/fiat";
import { fiatConceptOn } from "@/server/flags";
import { handle, json } from "@/server/http";
import { clientKey, rateLimit } from "@/server/rate-limit";

// Cash accounts: live rates for the concept screen. Refused on mainnet and
// when the flag is off, so the screen cannot appear where it would imply
// Splashz can hold someone's money.

export async function GET(req: Request) {
  try {
    if (!fiatConceptOn()) return json({ error: "Cash accounts aren't available." }, { status: 404 });
    rateLimit("quote", `fiat:${clientKey(req)}`);
    return json(await getFiatRates(), { headers: { "cache-control": "public, max-age=60" } });
  } catch (e) {
    return handle(e);
  }
}
