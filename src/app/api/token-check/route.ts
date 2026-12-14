import { z } from "zod";
import { checkToken } from "@/server/token-check";
import { handle, json } from "@/server/http";
import { clientKey, rateLimit } from "@/server/rate-limit";

// The checks shown before someone spends money on a token.
//
// Public: a mint address is public on Solana and the answer says nothing
// about who asked. Rate-limited per visitor all the same, because each call
// can reach CoinGecko twice and the Market search box invites pasting.

const Query = z.object({
  // Base58, 32-44 chars: the same shape the rest of the app accepts.
  mint: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, "Not a Solana token address."),
});

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const { mint } = Query.parse({ mint: url.searchParams.get("mint") ?? "" });
    rateLimit("quote", clientKey(req));
    const result = await checkToken(mint);
    return json(result, {
      // 60 s, matching the server-side cache: the signals behind this move in
      // hours, and the Market search box can ask for the same token twice.
      headers: { "cache-control": "public, max-age=60" },
    });
  } catch (e) {
    return handle(e);
  }
}
