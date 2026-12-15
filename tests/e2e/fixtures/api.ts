import { test as base, expect, type APIRequestContext, type Page, type Route } from "@playwright/test";
import { AISYAH_WALLET, DEVNET_USDC, E2E_WALLET } from "./addresses";

// Browser-side fakes for the API routes whose answers come from outside
// (CoinGecko, Solana RPC, Jupiter). Each test starts from these defaults and
// overrides what it needs. Routes that only read the local test database
// (menus, the café feed, handle rules) are left real unless a test says so.

/** 4.19 MYR per USD, fixed point 1e8. */
export const MYR_PER_USDC = "419000000";
export const NOW = () => new Date().toISOString();

export type Json = Record<string, unknown> | unknown[];
type Handler = Json | ((route: Route) => Promise<void> | void);

export const defaults = {
  "/api/prices": { myrPerUsdc: MYR_PER_USDC, myrPerUsdt: "418500000", asOf: NOW(), stale: false, images: {} },
  "/api/balances": {
    owner: E2E_WALLET,
    // 25 devnet USDC = RM 104.75 at 4.19.
    tokens: [{ symbol: "USDC", mint: DEVNET_USDC, decimals: 6, name: "US dollar stablecoin (devnet)", base: "25000000", sen: "10475" }],
    totalSen: "10475",
    myrPerUsdc: MYR_PER_USDC,
    priceAsOf: NOW(),
    priceStale: false,
  },
  // The display-currency rate table. Round numbers against MYR_PER_USDC so a
  // RM 104.75 balance is exactly US$ 25.00 and Rp 400,000.
  "/api/fx": {
    perUsdc: {
      USD: "100000000",
      MYR: MYR_PER_USDC,
      SGD: "130000000",
      IDR: "1600000000000",
      PHP: "5800000000",
      THB: "3400000000",
      VND: "2500000000000",
      EUR: "92000000",
      GBP: "78000000",
      AUD: "155000000",
      CAD: "144000000",
      NGN: "137000000000",
    },
    asOf: NOW(),
    stale: false,
    source: "CoinGecko",
  },
  "/api/activity": { items: [] },
  "/api/deposits": { items: [], scanError: null, checkWindowMs: 300000, screening: "US Treasury OFAC sanctions list" },
  "/api/convert": { available: false, reason: "Convert uses Jupiter on mainnet, so it's off in judge mode.", offers: [] },
  // Market calls CoinGecko from the server, which the browser block can't stop.
  "/api/market": {
    segment: "top",
    vs: "myr",
    asOf: NOW(),
    stale: false,
    source: "CoinGecko",
    rows: [{ id: "solana", symbol: "SOL", name: "Solana", image: null, price: 275.41, change24h: -0.4, rank: 7, spark: [1, 1.2, 1.1], peg: null }],
  },
  "/api/market/*": {
    id: "solana",
    symbol: "SOL",
    name: "Solana",
    image: null,
    rank: 7,
    vs: "myr",
    price: 275.41,
    change24h: -0.4,
    marketCap: 163950000000,
    volume24h: 30000000000,
    fdv: 176600000000,
    watchOnly: false,
    stock: false,
    jupiter: null,
    perps: true,
    profile: null,
    // SOL's SC Shariah Advisory Council ruling (264th meeting), as the server sends it.
    shariah: { enabled: true, ruling: { meeting: 264, date: "2023-01-12", note: null } },
    asOf: NOW(),
    stale: false,
    source: "CoinGecko",
  },
  // Registered after "/api/market/*", so it wins for the candles path.
  "/api/market/*/candles": {
    id: "solana",
    vs: "myr",
    range: "7D",
    intervalMs: 3600000,
    candles: [
      { t: Date.UTC(2026, 11, 4, 0), o: 294.6, h: 300.1, l: 290.2, c: 298.4, v: 30000000000 },
      { t: Date.UTC(2026, 11, 4, 1), o: 298.4, h: 307.5, l: 296.0, c: 305.2, v: 31000000000 },
      { t: Date.UTC(2026, 11, 4, 2), o: 305.2, h: 306.0, l: 270.1, c: 273.9, v: 32000000000 },
    ],
    change: -10.4,
    asOf: NOW(),
    stale: false,
    source: "CoinGecko",
  },
  "/api/peg": {
    symbol: "USDC",
    peg: "USD",
    status: "held",
    price: "100000000",
    currentBps: 0,
    maxBps: 12,
    samples: 168,
    days: 7,
    bandBps: 100,
    series: [0, 5, -3, 2],
    asOf: NOW(),
    stale: false,
    reason: null,
    source: "CoinGecko",
  },
  // Yields come from DeFiLlama on the server; the browser sees none here.
  "/api/yields": { vaults: [], rates: {}, available: false, stale: false, source: "DeFiLlama", asOf: NOW() },
  "/api/me": { handle: "sky" },
  "/api/contacts": { items: [{ handle: "aisyah", address: AISYAH_WALLET }] },
  "/api/earn": {
    available: false,
    reason: "Earn uses Jupiter Lend on mainnet, so it's off in judge mode.",
    vault: { jlMint: "9BEcn9aPEmhSPbPQeFGjidRiEKki46fVQDyPpSQXPA2D", rateBps: 325, supplyBps: 300, rewardsBps: 25, totalAssetsBase: "1", withdrawableBase: null },
    avg30dBps: 447,
    position: null,
    earnedBase: null,
  },
  // Stake SOL (D50): mainnet only, so off on the devnet test build. Rates are
  // DeFiLlama's, the SOL price CoinGecko's (RM 650.12345678 per SOL).
  "/api/stake": {
    available: false,
    reason: "Stake SOL runs on mainnet only. Jupiter has no devnet.",
    mint: "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v",
    pool: null,
    apy: { avg30dBps: 514, latestBps: 520, asOf: NOW() },
    solMyr: "65012345678",
    priceAsOf: NOW(),
    wallet: null,
    reserveLamports: "50000000",
    slippageBps: 50,
    asOf: NOW(),
  },
} satisfies Record<string, Json>;

export type FakeRoutes = Partial<Record<keyof typeof defaults | (string & {}), Handler>>;

export const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

/**
 * Whether a URL path matches a fake's path. A path ending in "/*" matches
 * anything under it; a "*" segment elsewhere matches exactly one segment,
 * so "/api/market/" + "*" + "/candles" matches "/api/market/solana/candles".
 */
export function matchesPath(pattern: string, pathname: string): boolean {
  if (pattern.endsWith("/*")) {
    const head = pattern.slice(0, -1);
    if (!head.includes("*")) return pathname.startsWith(head);
  }
  if (!pattern.includes("*")) return pathname === pattern;
  const parts = pattern.split("/").map((seg) => (seg === "*" ? "[^/]+" : seg.replace(/[.+?^${}()|[\]\\]/g, "\\$&")));
  return new RegExp(`^${parts.join("/")}$`).test(pathname);
}

/**
 * Fake API routes by path (see matchesPath). Routes registered later win, so
 * a test's own fakes beat the defaults.
 */
export async function fakeApi(page: Page, routes: FakeRoutes) {
  for (const [path, handler] of Object.entries(routes)) {
    if (handler === undefined) continue;
    await page.route(
      (url) => matchesPath(path, url.pathname),
      async (route) => (typeof handler === "function" ? handler(route) : json(route, handler)),
    );
  }
}

/** "Sign in" as the watch-only test wallet: an address that can't sign. */
export async function signIn(page: Page, address = E2E_WALLET) {
  await page.addInitScript((a) => {
    (window as unknown as Record<string, unknown>).__SPLASH_WATCH_WALLET__ = a;
  }, address);
}

/**
 * Signed in with a wallet proof already cached for the session, as after a
 * real first signature. Only for tests whose server routes are faked: the
 * proof's signature is never checked.
 */
export async function signInWithCachedProof(page: Page, address = E2E_WALLET) {
  await signIn(page, address);
  await page.addInitScript((wallet) => {
    const value = btoa(JSON.stringify({ wallet, issuedAt: new Date().toISOString(), signature: btoa("e2e") }));
    sessionStorage.setItem(`splashz-proof:v2:${wallet}`, value);
  }, address);
}

// A request the server reset, sent once more.
//
// Four workers queue on one in-process PGlite database, so a keep-alive
// socket can sit idle for a while between calls. Node closes an idle socket
// after server.keepAliveTimeout, and Playwright can pick that very socket for
// the next request: the write lands on a half-closed connection and comes
// back as ECONNRESET with no response at all. That is the transport, not the
// app, and it hit business.spec.ts once in a full run.
//
// Only a reset is retried, and only once, on a fresh connection. An assertion
// never reaches here, a 4xx or 5xx is a real response and is returned as-is,
// and a server that is genuinely down still fails on the second try.
const RESET = /ECONNRESET|socket hang up|EPIPE|ECONNREFUSED/i;
const RETRIED = ["get", "post", "put", "patch", "delete", "head", "fetch"];

function retryOnReset(ctx: APIRequestContext): APIRequestContext {
  return new Proxy(ctx, {
    get(target, prop) {
      const value = Reflect.get(target, prop) as unknown;
      if (typeof value !== "function") return value;
      const call = value.bind(target) as (...a: unknown[]) => Promise<unknown>;
      if (!RETRIED.includes(String(prop))) return call;
      return async (...args: unknown[]) => {
        try {
          return await call(...args);
        } catch (e) {
          if (!RESET.test(String((e as Error)?.message ?? e))) throw e;
          return await call(...args);
        }
      };
    },
  });
}
export const test = base.extend<{ api: void }>({
  // Named `provide`, not `use`: Playwright passes it positionally, and the
  // react-hooks lint rule reads a bare `use(...)` here as the React hook.
  request: async ({ request }, provide) => {
    await provide(retryOnReset(request));
  },
  api: [
    async ({ page }, use) => {
      // Never reach real price or chain data from the browser, and never load
      // remote coin images: every network answer in a test is a fixture.
      await page.route(/coingecko\.com|solana\.com|helius|jup\.ag/, (r) => r.abort());
      // Trade asks once about futures experience. Answer it for every test
      // except the test of that question (it sets e2e-ask-level, then reloads).
      await page.addInitScript(() => {
        try {
          if (!localStorage.getItem("e2e-ask-level")) localStorage.setItem("splashz-trade-level:v1", "experienced");
        } catch {
          /* no storage */
        }
      });
      await fakeApi(page, defaults);
      await use();
    },
    { auto: true },
  ],
});

export { expect };
