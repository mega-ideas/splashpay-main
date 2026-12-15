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

  // Only "/" moves. A deep link, an API call and the table QR codes under /m
  // have to keep working on either host - a printed code cannot be reissued.
  it("leaves every path but the root alone, on both hosts", () => {
    for (const path of ["/market", "/sign-in", "/m/kopi-corner/t/1", "/api/fx", "/business"]) {
      expect(at("splashz.vercel.app", path)).toEqual({ kind: "next" });
      expect(at(WALLET, path)).toEqual({ kind: "next" });
    }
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
