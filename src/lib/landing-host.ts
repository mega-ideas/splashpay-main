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
// Everything else on the marketing host is sent to the app's host, same path
// and query. That is not tidiness: the app answers on both hosts, so a deep
// link like splashz.vercel.app/market would let someone sign in on the
// marketing origin, and Privy keeps its session per origin - they would then
// follow "Open Splashz" and arrive at the wallet signed out. One origin owns
// sign-in. A redirect keeps the printed table QR codes under /m working, since
// the path survives the hop and a code cannot be reissued.
//
// The APIs, the build output and files are never touched (admin-host's
// passesThrough), nor is /landing itself, which is where the static page and
// its artwork live.

import { DEFAULT_ADMIN_HOST, isLocalHost, normalizeHost, passesThrough } from "./admin-host";

/** Built by design/preview/build.mjs; served from public/. */
export const LANDING_PAGE = "/landing/index.html";

export type LandingRouting = { kind: "next" } | { kind: "rewrite"; pathname: string } | { kind: "redirect"; host: string };

/** The static landing page and its artwork; served as-is on either host. */
function isLandingAsset(pathname: string): boolean {
  return pathname === "/landing" || pathname.startsWith("/landing/");
}

export function landingRouting(input: {
  host: string | null | undefined;
  pathname: string;
  walletHost?: string | null;
  adminHost?: string | null;
}): LandingRouting {
  // Unconfigured means one host, and it is the app's: a local run and the
  // end-to-end suite both expect the wallet at "/".
  const walletHost = normalizeHost(input.walletHost);
  if (!walletHost) return { kind: "next" };

  const host = normalizeHost(input.host);
  if (!host) return { kind: "next" };
  // A local host keeps the app even if WALLET_HOST is set, so setting it in
  // .env.local cannot quietly replace the app you are working on.
  if (host === walletHost || isLocalHost(host)) return { kind: "next" };
  // The admin host is not the marketing host. adminRouting has already had
  // its say on it and returns "next" for /admin itself, so without this the
  // redirect below would send the whole admin area to the wallet.
  if (host === normalizeHost(input.adminHost || DEFAULT_ADMIN_HOST)) return { kind: "next" };

  const { pathname } = input;
  if (pathname === "/") return { kind: "rewrite", pathname: LANDING_PAGE };
  if (isLandingAsset(pathname) || passesThrough(pathname)) return { kind: "next" };
  return { kind: "redirect", host: walletHost };
}
