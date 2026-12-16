import { describe, expect, it } from "vitest";
import { LANDING_PAGE, landingRouting } from "@/lib/landing-host";

/**
 * Which host gets the landing page and which gets the app (16 Dec 2026).
 *
 * The rule has to hold both ways or the deploy breaks while still looking
 * fine: send the app's own host to the landing and the wallet is unreachable,
 * leave the marketing host on the app and the pitch never shows.
 */
const WALLET = "splashz-wallet.vercel.app";
const at = (host: string | null | undefined, pathname: string, walletHost: string | null | undefined = WALLET) =>
  landingRouting({ host, pathname, walletHost });

describe("landing host", () => {
  it("serves the landing page at the root of the marketing host", () => {
    expect(at("splashz.vercel.app", "/")).toEqual({ kind: "rewrite", pathname: LANDING_PAGE });
  });

  it("leaves the app's own host on the app", () => {
    expect(at(WALLET, "/")).toEqual({ kind: "next" });
  });

  it("drops the port and ignores case, since a Host header carries both", () => {
    expect(at(`${WALLET}:3000`, "/")).toEqual({ kind: "next" });
    expect(at(WALLET.toUpperCase(), "/")).toEqual({ kind: "next" });
  });

  it("leaves every path on the app's own host alone", () => {
    for (const path of ["/", "/market", "/sign-in", "/m/kopi-corner/t/1", "/api/fx", "/business"]) {
      expect(at(WALLET, path)).toEqual({ kind: "next" });
    }
  });

  // One origin owns sign-in. The app answers on both hosts, and Privy keeps
  // its session per origin, so signing in on the marketing host would strand
  // the visitor signed out the moment they crossed to the wallet.
  it("sends the app's own paths on the marketing host to the app's host", () => {
    for (const path of ["/market", "/sign-in", "/assets", "/business", "/m/kopi-corner/t/1"]) {
      expect(at("splashz.vercel.app", path)).toEqual({ kind: "redirect", host: WALLET });
    }
  });

  // The APIs, the build output and files are never redirected: a redirect
  // there would eat a font or break a fetch rather than move a visitor.
  it("never touches the APIs, build output or files", () => {
    for (const path of [
      "/api",
      "/api/fx",
      "/_next/static/chunk.js",
      "/favicon.ico",
      "/manifest.webmanifest",
      "/brand/splashz-swirl.webp",
      // The landing's own artwork, which sits OUTSIDE /landing and so depends
      // on the file rule alone. Redirect these and the page loads with no
      // pictures, which is the most visible way this could break.
      "/splashz/blueprint/hero-pay.webp",
      "/landing/geist-variable.woff2",
    ]) {
      expect(at("splashz.vercel.app", path)).toEqual({ kind: "next" });
    }
  });

  // The landing page itself and its artwork are served from the marketing
  // host - redirecting them would bounce the page away from its own images.
  it("serves the landing page's own files where they are", () => {
    for (const path of ["/landing", "/landing/index.html", "/landing/art/mark.svg"]) {
      expect(at("splashz.vercel.app", path)).toEqual({ kind: "next" });
    }
  });

  // adminRouting answers "next" for /admin on the admin host, so without an
  // explicit pass the redirect below would send the whole admin area away.
  it("leaves the admin host to the admin area", () => {
    const admin = (pathname: string) =>
      landingRouting({ host: "admin.splashz.xyz", pathname, walletHost: WALLET, adminHost: "admin.splashz.xyz" });
    expect(admin("/")).toEqual({ kind: "next" });
    expect(admin("/admin/shops")).toEqual({ kind: "next" });
    // And with ADMIN_HOST unset, the documented default is still not marketing.
    expect(landingRouting({ host: "admin.splashz.xyz", pathname: "/admin", walletHost: WALLET })).toEqual({ kind: "next" });
  });

  // Called directly, not through at(): passing undefined to a parameter with
  // a default gets the default, so the helper would quietly test the
  // configured case instead of the unconfigured one.
  it("leaves every host on the app when no wallet host is configured", () => {
    expect(landingRouting({ host: "splashz.vercel.app", pathname: "/" })).toEqual({ kind: "next" });
    expect(landingRouting({ host: "splashz.vercel.app", pathname: "/", walletHost: undefined })).toEqual({ kind: "next" });
    expect(landingRouting({ host: "splashz.vercel.app", pathname: "/", walletHost: null })).toEqual({ kind: "next" });
    expect(landingRouting({ host: "splashz.vercel.app", pathname: "/", walletHost: "" })).toEqual({ kind: "next" });
  });

  // So that setting WALLET_HOST in .env.local cannot quietly replace the app
  // you are working on with the marketing page.
  it("keeps a local host on the app even when a wallet host is set", () => {
    for (const host of ["localhost:3000", "127.0.0.1", "[::1]:3000", "splashz.localhost"]) {
      expect(at(host, "/")).toEqual({ kind: "next" });
    }
  });

  it("leaves a request with no Host header alone rather than guessing", () => {
    expect(at(null, "/")).toEqual({ kind: "next" });
    expect(at(undefined, "/")).toEqual({ kind: "next" });
  });
});
