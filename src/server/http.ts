import "server-only";
import { ZodError } from "zod";
import { CheckoutError } from "@/server/orders";
import { MissingEnvError } from "@/server/env";
import { PriceUnavailableError } from "@/server/coingecko";
import { SwapUnavailableError } from "@/server/jupiter";
import { ApiError } from "@/server/errors";

/** JSON with bigint support (money is bigint on the server). */
export function json(data: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(data, (_, v) => (typeof v === "bigint" ? v.toString() : v)), {
    ...init,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...(init?.headers ?? {}) },
  });
}

/** Map known failures to honest messages; never leak internals or secrets. */
export function handle(e: unknown): Response {
  if (e instanceof ApiError) return json({ ...e.extra, error: e.message }, { status: e.status });
  if (e instanceof CheckoutError) return json({ error: e.message }, { status: e.status });
  if (e instanceof ZodError) return json({ error: "Bad request." }, { status: 400 });
  if (e instanceof MissingEnvError) return json({ error: `Not set up yet: ${e.variable}.` }, { status: 503 });
  if (e instanceof PriceUnavailableError) return json({ error: "Prices from CoinGecko are unavailable right now. Try again in a minute." }, { status: 503 });
  if (e instanceof SwapUnavailableError) return json({ error: "Jupiter has no route right now. Try again in a minute." }, { status: 503 });
  console.error("[api]", e instanceof Error ? e.message : "unknown error");
  // Not "no money moved": some routes run after the user's transaction was sent.
  return json({ error: "Something went wrong on our side. Try again in a minute." }, { status: 500 });
}
