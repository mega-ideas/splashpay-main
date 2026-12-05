import { describe, expect, it } from "vitest";
import { adminRouting, isAdminPath, normalizeHost } from "@/lib/admin-host";

const prod = (host: string, pathname: string, adminHost?: string) => adminRouting({ host, pathname, adminHost, production: true });

describe("normalizeHost", () => {
  it("lowercases and drops the port", () => {
    expect(normalizeHost("Admin.Splashz.XYZ:443")).toBe("admin.splashz.xyz");
    expect(normalizeHost("[::1]:3000")).toBe("[::1]");
    expect(normalizeHost(null)).toBe("");
  });
});

describe("admin host", () => {
  it("serves the admin area at the root", () => {
    expect(prod("admin.splashz.xyz", "/")).toEqual({ kind: "rewrite", pathname: "/admin" });
    expect(prod("admin.splashz.xyz", "/shops/shop_x")).toEqual({ kind: "rewrite", pathname: "/admin/shops/shop_x" });
  });

  it("leaves /admin, APIs, build files and static files alone", () => {
    for (const p of ["/admin", "/admin/shops/shop_x", "/api/admin/shops", "/api/rpc", "/_next/static/chunk.js", "/favicon.ico"]) {
      expect(prod("admin.splashz.xyz:443", p)).toEqual({ kind: "next" });
    }
  });

  it("follows ADMIN_HOST", () => {
    expect(prod("ops.example.test", "/", "ops.example.test")).toEqual({ kind: "rewrite", pathname: "/admin" });
    // The default admin host is then just another host.
    expect(prod("admin.splashz.xyz", "/admin", "ops.example.test")).toEqual({ kind: "not-found" });
  });
});

describe("other hosts", () => {
  it("hide the admin area in production", () => {
    for (const p of ["/admin", "/admin/shops/x", "/api/admin/shops", "/api/admin"]) {
      expect(prod("splashz.xyz", p)).toEqual({ kind: "not-found" });
      expect(prod("app.splashz.xyz", p)).toEqual({ kind: "not-found" });
    }
  });

  it("keep everything else", () => {
    expect(prod("splashz.xyz", "/")).toEqual({ kind: "next" });
    expect(prod("splashz.xyz", "/administrator")).toEqual({ kind: "next" });
    expect(prod("splashz.xyz", "/business/shop/start")).toEqual({ kind: "next" });
  });

  it("keep the admin area on local hosts and outside production", () => {
    for (const h of ["localhost:3100", "127.0.0.1:3000", "[::1]:3000", "splash.localhost"]) expect(prod(h, "/admin")).toEqual({ kind: "next" });
    expect(adminRouting({ host: "192.168.1.5:3000", pathname: "/admin", production: false })).toEqual({ kind: "next" });
  });
});

describe("isAdminPath", () => {
  it("matches whole segments only", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admins")).toBe(false);
    expect(isAdminPath("/api/administer")).toBe(false);
  });
});
