import { getDisplayFx } from "@/server/display-fx";
import { handle, json } from "@/server/http";
import { clientKey, rateLimit } from "@/server/rate-limit";

// The display-currency rate table. Public and read-only: it prices nothing
// and moves nothing, it only says what one USDC is worth in each currency so
// the screen can show a balance in the user's own money.

export async function GET(req: Request) {
  try {
    rateLimit("read", `fx:${clientKey(req)}`);
    return json(await getDisplayFx(), { headers: { "cache-control": "public, max-age=60" } });
  } catch (e) {
    return handle(e);
  }
}
