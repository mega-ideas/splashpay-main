// Host routing for the landing page (src/proxy.ts). Pure, so it's unit tested.
//
// The marketing site and the app are one deployment told apart by host
// (16 Dec 2026):
//
//  - On the app's own host (WALLET_HOST) nothing changes. "/" is the wallet
//    home and every route is where it has always been.
//  - On any other host "/" serves the landing page, so splashz.vercel.app
//    opens the pitch while the wallet keeps an address of its own.
//
// Host, not path: putting the app under /app would have renamed every route
// in it, and every link, redirect and test that names one, for a change that
// is really about which address the visitor typed.
//
// Sign-in stays on the app's host, and the landing's "Open Splashz" points
// straight at it. Privy keeps its session per origin, so anyone who signed in
// on the marketing host would reach the wallet signed out and be asked again.
//
// Only "/" is affected. Deep links, /api and the table QR codes under /m keep
// working on both hosts, so a printed code stays good whichever host it names.

import { isLocalHost, normalizeHost } from "./admin-host";

/** Built by design/preview/build.mjs; served from public/. */
export const LANDING_PAGE = "/landing/index.html";

export type LandingRouting = { kind: "next" } | { kind: "rewrite"; pathname: string };

export function landingRouting(input: { host: string | null | undefined; pathname: string; walletHost?: string | null }): LandingRouting {
  if (input.pathname !== "/") return { kind: "next" };

  // Unconfigured means one host, and it is the app's: a local run and the
  // end-to-end suite both expect the wallet at "/".
  const walletHost = normalizeHost(input.walletHost);
  if (!walletHost) return { kind: "next" };

  const host = normalizeHost(input.host);
  if (!host) return { kind: "next" };
  // A local host keeps the app even if WALLET_HOST is set, so setting it in
  // .env.local cannot quietly replace the app you are working on.
  if (host === walletHost || isLocalHost(host)) return { kind: "next" };

  return { kind: "rewrite", pathname: LANDING_PAGE };
}
