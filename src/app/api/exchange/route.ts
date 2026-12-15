import { z } from "zod";
import { exchangeConnected, getExchangeQuote } from "@/server/exchange";
import { handle, json } from "@/server/http";
import { clientKey, rateLimit } from "@/server/rate-limit";

// Buying and selling a coin inside Splashz through a regulated exchange.
// Until an exchange is configured this answers `connected: false` with the
// sentence the screen shows; it never quotes a price Splashz cannot get.

const Ask = z.object({
  symbol: z.string().regex(/^[A-Za-z0-9]{1,16}$/),
  side: z.enum(["buy", "sell"]),
  /** Minor units of `currency`, as a string so a big number survives JSON. */
  amountMinor: z.string().regex(/^\d{1,18}$/),
  currency: z.string().regex(/^[A-Z]{3}$/),
});

export async function GET(req: Request) {
  try {
    rateLimit("quote", `exchange:${clientKey(req)}`);
    const url = new URL(req.url);
    // With nothing configured there is nothing to ask, so say so without
    // parsing: a malformed query shouldn't read as "the exchange said no".
    if (!exchangeConnected()) return json(await getExchangeQuote({ symbol: "X", side: "buy", amountMinor: 0n, currency: "USD" }));
    const parsed = Ask.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success) return json({ error: "Bad request." }, { status: 400 });
    const { symbol, side, amountMinor, currency } = parsed.data;
    return json(await getExchangeQuote({ symbol: symbol.toUpperCase(), side, amountMinor: BigInt(amountMinor), currency }));
  } catch (e) {
    return handle(e);
  }
}
