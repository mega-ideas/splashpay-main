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
