import { NextResponse, type NextRequest } from "next/server";
import { adminRouting } from "@/lib/admin-host";
import { landingRouting } from "@/lib/landing-host";

// Next 16 request proxy (formerly middleware.ts). It routes by host, and
// only by host:
//
//  - the admin area on the admin host, hidden everywhere else in production
//    (lib/admin-host.ts);
//  - the landing page at "/" on any host that is not the app's own
//    (lib/landing-host.ts), so the marketing site and the wallet can share
//    one deployment.
//
// Authorisation is NOT done here: every admin API call checks the wallet
// proof against ADMIN_WALLETS on the server.

export function proxy(request: NextRequest) {
  const route = adminRouting({
    host: request.headers.get("host") ?? request.nextUrl.host,
    pathname: request.nextUrl.pathname,
    // Not a secret: a host name. Read here directly because the proxy must not
    // pull in server-only modules.
    adminHost: process.env.ADMIN_HOST,
    production: process.env.NODE_ENV === "production",
  });

  if (route.kind === "rewrite") {
    const url = request.nextUrl.clone();
    url.pathname = route.pathname;
    return NextResponse.rewrite(url);
  }
  if (route.kind === "not-found") {
    return new NextResponse("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  }

  // After the admin decision, never before it: on the admin host "/" is the
  // admin area, and the landing page must not take it.
  const landing = landingRouting({
    host: request.headers.get("host") ?? request.nextUrl.host,
    pathname: request.nextUrl.pathname,
    // Not secrets: host names. Read here directly because the proxy must not
    // pull in server-only modules.
    walletHost: process.env.WALLET_HOST,
    adminHost: process.env.ADMIN_HOST,
  });
  if (landing.kind === "rewrite") {
    const url = request.nextUrl.clone();
    url.pathname = landing.pathname;
    return NextResponse.rewrite(url);
  }
  if (landing.kind === "redirect") {
    const url = request.nextUrl.clone();
    url.host = landing.host;
    url.port = "";
    url.protocol = "https:";
    // 307, not 308: the method and body survive either way, but a permanent
    // redirect is cached by the browser indefinitely, so clearing WALLET_HOST
    // later would not undo it for anyone who had already been sent across.
    return NextResponse.redirect(url, 307);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
