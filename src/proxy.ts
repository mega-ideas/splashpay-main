import { NextResponse, type NextRequest } from "next/server";
import { adminRouting } from "@/lib/admin-host";

// Next 16 request proxy (formerly middleware.ts). Its only job: serve the
// admin area on the admin host and hide it everywhere else in production.
// See lib/admin-host.ts. Authorisation is NOT done here: every admin API call
// checks the wallet proof against ADMIN_WALLETS on the server.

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
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
