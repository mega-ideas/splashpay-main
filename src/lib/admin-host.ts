// Host routing for the admin area (src/proxy.ts). Pure, so it's unit tested.
//
//  - On the admin host (ADMIN_HOST, default admin.splashz.xyz), every page
//    path is served from /admin: "/" shows /admin, "/shops/x" shows
//    /admin/shops/x. /api, /_next and files pass through untouched.
//  - On any other host, /admin and /api/admin answer 404 in production.
//    Local hosts (localhost, 127.0.0.1, [::1], *.localhost) keep them for
//    development and the end-to-end tests.
//
// This only hides the area. Every admin API call still needs a wallet proof
// from a wallet in ADMIN_WALLETS (server/admin.ts), whatever the host.

export const DEFAULT_ADMIN_HOST = "admin.splashz.xyz";

export type AdminRouting = { kind: "next" } | { kind: "rewrite"; pathname: string } | { kind: "not-found" };

/** "Admin.Splashz.xyz:443" → "admin.splashz.xyz". IPv6 literals keep their brackets. */
export function normalizeHost(host: string | null | undefined): string {
  const h = (host ?? "").trim().toLowerCase();
  if (h.startsWith("[")) return h.slice(0, h.indexOf("]") + 1);
  return h.replace(/:\d+$/, "");
}

export function isLocalHost(host: string): boolean {
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".localhost");
}

export function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/") || pathname === "/api/admin" || pathname.startsWith("/api/admin/");
}

/**
 * Paths no host rule may touch: the APIs, the build output and any file.
 * Exported because lib/landing-host.ts has to honour exactly the same set -
 * two copies of this would drift, and the day they did a redirect would start
 * eating /api or a font.
 */
export function passesThrough(pathname: string): boolean {
  return (
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    // Files: favicon.ico, icon.png, manifest.webmanifest, fonts…
    /\/[^/]+\.[a-z0-9]+$/i.test(pathname)
  );
}

export function adminRouting(input: { host: string | null | undefined; pathname: string; adminHost?: string | null; production: boolean }): AdminRouting {
  const host = normalizeHost(input.host);
  const adminHost = normalizeHost(input.adminHost || DEFAULT_ADMIN_HOST);
  const { pathname } = input;

  if (host === adminHost) {
    if (isAdminPath(pathname) || passesThrough(pathname)) return { kind: "next" };
    return { kind: "rewrite", pathname: pathname === "/" ? "/admin" : `/admin${pathname}` };
  }

  if (isAdminPath(pathname) && input.production && !isLocalHost(host)) return { kind: "not-found" };
  return { kind: "next" };
}
