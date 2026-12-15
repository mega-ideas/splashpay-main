import { describe, expect, it } from "vitest";
import { sameSiteBrowserRequest } from "@/server/http";

/**
 * The RPC proxy's cross-site guard. It used to compare the Origin header
 * against `new URL(req.url).origin`, which refuses every call once anything
 * terminates TLS in front of the app - the browser says https, the Node
 * process behind the proxy sees http. That took down the whole café payment
 * flow over a Cloudflare tunnel: the wallet could not fetch a blockhash, so
 * nothing could be signed.
 */
function req(url: string, headers: Record<string, string>): Request {
  return new Request(url, { method: "POST", headers });
}

describe("the RPC proxy's cross-site guard", () => {
  it("allows the page it is served from", () => {
    expect(
      sameSiteBrowserRequest(req("https://splashz.example/api/rpc", { origin: "https://splashz.example", host: "splashz.example" })),
    ).toBe(true);
  });

  it("allows a browser behind a proxy that terminates TLS", () => {
    // The regression. Browser sends https; the app sees a plain http URL.
    expect(
      sameSiteBrowserRequest(
        req("http://tunnel.example/api/rpc", { origin: "https://tunnel.example", host: "tunnel.example" }),
      ),
    ).toBe(true);
  });

  it("allows a browser when the proxy rewrote Host and forwarded the real one", () => {
    expect(
      sameSiteBrowserRequest(
        req("http://localhost:3000/api/rpc", {
          origin: "https://tunnel.example",
          host: "localhost:3000",
          "x-forwarded-host": "tunnel.example",
        }),
      ),
    ).toBe(true);
  });

  it("reads the public host from the front of a proxy chain", () => {
    expect(
      sameSiteBrowserRequest(
        req("http://localhost:3000/api/rpc", {
          origin: "https://tunnel.example",
          host: "localhost:3000",
          "x-forwarded-host": "tunnel.example, inner.proxy",
        }),
      ),
    ).toBe(true);
  });

  it("still refuses another site's page, which is the whole point", () => {
    expect(
      sameSiteBrowserRequest(req("https://splashz.example/api/rpc", { origin: "https://evil.example", host: "splashz.example" })),
    ).toBe(false);
  });

  it("refuses a look-alike host rather than matching on a suffix", () => {
    expect(
      sameSiteBrowserRequest(req("https://splashz.example/api/rpc", { origin: "https://notsplashz.example", host: "splashz.example" })),
    ).toBe(false);
  });

  it("treats a different port as a different site", () => {
    expect(
      sameSiteBrowserRequest(req("http://localhost:3000/api/rpc", { origin: "http://localhost:4000", host: "localhost:3000" })),
    ).toBe(false);
  });

  it("refuses an Origin it cannot parse", () => {
    expect(sameSiteBrowserRequest(req("https://splashz.example/api/rpc", { origin: "not a url", host: "splashz.example" }))).toBe(false);
  });

  it("lets a request with no Origin through, as it always did", () => {
    // Non-browser callers never sent one; this guard was only ever about
    // stopping another site's page, and tightening it here would break
    // server-to-server use without stopping anybody.
    expect(sameSiteBrowserRequest(req("https://splashz.example/api/rpc", { host: "splashz.example" }))).toBe(true);
  });
});
