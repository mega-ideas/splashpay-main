import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  // Camera for Scan, microphone for Zeke; nothing else.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const config: NextConfig = {
  reactStrictMode: true,
  // The test run builds into its own folder (14 Dec). A Playwright run pins
  // the feature flags off, so when it shared .next with the demo it left the
  // demo serving a build with Perps and Save & Win missing - the server was
  // still up, so nothing looked wrong until a screen was opened. Set
  // NEXT_DIST_DIR to keep the two apart; both build and start read it.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Serving `next dev` through a tunnel so the phone can reach it: without
  // the origin listed here Next refuses to boot its client runtime on a
  // cross-origin host, so the page server-renders, never hydrates, and every
  // button is dead - the screen looks fine and goes nowhere. Dev only; a
  // production build does not consult this.
  allowedDevOrigins: ["*.trycloudflare.com", "*.local", "192.168.*.*", "10.*.*.*"],
  poweredByHeader: false,
  images: {
    // Coin logos come from the CoinGecko API at runtime (D29).
    remotePatterns: [
      { protocol: "https", hostname: "coin-images.coingecko.com" },
      { protocol: "https", hostname: "assets.coingecko.com" },
    ],
  },
  serverExternalPackages: ["@electric-sql/pglite"],
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    // The landing page is a static file built by design/preview/build.mjs
    // (pnpm landing:build); "Open app" on it goes to /welcome.
    return [{ source: "/landing", destination: "/landing/index.html" }];
  },
};

export default config;
