import "server-only";
import { ApiError } from "@/server/errors";

// Sliding-window limits in memory, per server instance. On serverless each
// instance counts on its own, so this slows a loop or a script down; it isn't
// a hard global quota. Hard money limits live in the daily cap (spend.ts).

export const LIMITS = {
  /** POST /api/orders: each call reserves an order number and quotes Jupiter. */
  order: { max: 10, windowMs: 10 * 60_000 },
  /** POST /api/orders/quote: CoinGecko, Jupiter and RPC reads. */
  quote: { max: 30, windowMs: 60_000 },
  /** /api/rpc: the browser's read-mostly RPC (keeps the Helius key server-side). */
  rpc: { max: 120, windowMs: 60_000 },
  /** POST /api/orders/:id/verify, per visitor and order: the app and receipt poll it. */
  verify: { max: 60, windowMs: 60_000 },
  /** GET /api/activity, per visitor and wallet (a café shares one address): Home and asset pages poll it every 30 s. */
  activity: { max: 60, windowMs: 60_000 },
  /** GET /api/balances and /api/deposits, per visitor and wallet: RPC reads the screens poll. */
  read: { max: 60, windowMs: 60_000 },
  /** Send, cash-out and Earn builds, per wallet: each quotes, simulates and holds the daily cap. */
  build: { max: 20, windowMs: 60_000 },
} as const;

export type Bucket = keyof typeof LIMITS;

const hits = new Map<string, number[]>();

export function rateLimit(bucket: Bucket, key: string, now = Date.now()): void {
  const { max, windowMs } = LIMITS[bucket];
  const k = `${bucket}:${key}`;
  const recent = (hits.get(k) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(k, recent);
    throw new ApiError(429, "Too many requests. Wait a minute and try again.");
  }
  recent.push(now);
  hits.set(k, recent);
  if (hits.size > 10_000) {
    for (const [kk, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(kk);
  }
}

/** Best-effort client address for per-visitor limits (Vercel sets x-forwarded-for). */
export function clientKey(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.headers.get("x-real-ip") || "unknown";
}

/** Tests only. */
export function __resetRateLimits() {
  hits.clear();
}
