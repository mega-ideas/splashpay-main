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

/**
 * Is this a browser call from our own site?
 *
 * Guards the RPC proxy so another site's page can't spend our Helius quota.
 *
 * Comparing the Origin header against `new URL(req.url).origin` looks right
 * and breaks behind anything that terminates TLS for us. The browser sends
 * `https://example.com`; the Node process behind the proxy sees the request
 * as plain http, so the two origins differ by scheme alone and every single
 * call is refused. That is what a Cloudflare tunnel did to the whole café
 * payment flow: the wallet could not fetch a blockhash, so no payment could
 * be signed at all.
 *
 * So compare hosts, and take the public host from the forwarded header when
 * a proxy set one. Dropping the scheme from the comparison costs nothing
 * here: a page on another site cannot set Host or X-Forwarded-Host on a
 * request to us, and a caller that is not a browser already skips this check
 * by sending no Origin at all - which is the point, since this stops
 * cross-site browser use, not determined callers.
 */
export function sameSiteBrowserRequest(req: Request): boolean {
  const origin = req.headers.get("origin");
  // No Origin means it isn't a cross-site browser request. Same-origin GETs
  // and non-browser callers land here.
  if (!origin) return true;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    // An Origin we can't parse is not one we'll trust.
    return false;
  }
  // A chain of proxies appends, so the public host is the first entry.
  const forwarded = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwarded || req.headers.get("host") || new URL(req.url).host;
  return originHost === host;
}
