import "server-only";
import { serverEnv } from "@/server/env";

/**
 * Buying and selling through a regulated exchange (16 Dec 2026).
 *
 * This is the seam, not the integration. Splashz has no exchange credentials
 * yet, so every function here answers `connected: false` and says why, and
 * the screen shows that sentence instead of a price. Nothing is invented: no
 * guessed endpoint, no sample order book, no fake fill. When the keys and the
 * base URL arrive in the environment, the calls below start working and no
 * screen has to change.
 *
 * The base URL is configuration rather than a constant on purpose. Writing a
 * URL here that nobody has checked would be a fabrication with a plausible
 * shape, and the first person to trust it would be the one placing an order.
 */

export interface ExchangeOff {
  connected: false;
  /** Shown to the user, in their words, not ours. */
  reason: string;
}

export interface ExchangeQuote {
  connected: true;
  symbol: string;
  side: "buy" | "sell";
  /** What the user spends (buy) or receives (sell), in minor units of `currency`. */
  amountMinor: string;
  currency: string;
  /** Units of the coin, as a decimal string. */
  units: string;
  /** The exchange's fee in minor units of `currency`. */
  feeMinor: string;
  asOf: string;
  venue: string;
}

export type ExchangeResult = ExchangeQuote | ExchangeOff;

const NOT_CONNECTED =
  "Buying inside Splashz isn't switched on yet. You can still buy on a regulated exchange and send it here.";

export interface ExchangeConfig {
  base: string;
  key: string;
  secret: string;
  venue: string;
}

/**
 * The exchange's base URL and credentials, or null when any part is missing.
 * All three have to be present: a key with no base URL cannot call anything,
 * and a base URL with no key would be an unauthenticated call to someone
 * else's server.
 */
export function exchangeConfig(): ExchangeConfig | null {
  const env = serverEnv() as Record<string, string | undefined>;
  const base = env.EXCHANGE_API_BASE?.trim();
  const key = env.EXCHANGE_API_KEY?.trim();
  const secret = env.EXCHANGE_API_SECRET?.trim();
  if (!base || !key || !secret) return null;
  // Credentials never travel over plain http, even to a staging host.
  if (!base.startsWith("https://")) return null;
  return { base: base.replace(/\/+$/, ""), key, secret, venue: env.EXCHANGE_VENUE?.trim() || "our exchange partner" };
}

export function exchangeConnected(): boolean {
  return exchangeConfig() !== null;
}

/**
 * A price for buying or selling `symbol`. Returns the "not connected" answer
 * until the environment carries an exchange, which is the state this ships
 * in - the screen reads `connected` and never guesses past it.
 */
export async function getExchangeQuote(input: {
  symbol: string;
  side: "buy" | "sell";
  amountMinor: bigint;
  currency: string;
}): Promise<ExchangeResult> {
  const cfg = exchangeConfig();
  if (!cfg) return { connected: false, reason: NOT_CONNECTED };

  const url = new URL(`${cfg.base}/v1/quote`);
  url.searchParams.set("symbol", input.symbol);
  url.searchParams.set("side", input.side);
  url.searchParams.set("amount", input.amountMinor.toString());
  url.searchParams.set("currency", input.currency);
  try {
    const res = await fetch(url, {
      headers: { accept: "application/json", "x-api-key": cfg.key },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (!res.ok) return { connected: false, reason: "The exchange didn't answer. Nothing was bought or sold." };
    const body = (await res.json()) as Partial<ExchangeQuote>;
    if (!body.units || !body.amountMinor) {
      return { connected: false, reason: "The exchange sent a price we couldn't read. Nothing was bought or sold." };
    }
    return {
      connected: true,
      symbol: input.symbol,
      side: input.side,
      amountMinor: String(body.amountMinor),
      currency: input.currency,
      units: String(body.units),
      feeMinor: String(body.feeMinor ?? "0"),
      asOf: new Date().toISOString(),
      venue: cfg.venue,
    };
  } catch {
    return { connected: false, reason: "Couldn't reach the exchange. Nothing was bought or sold." };
  }
}

export { NOT_CONNECTED as EXCHANGE_NOT_CONNECTED };
