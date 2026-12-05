import "server-only";
import { ApiError } from "@/server/errors";

// Per-wallet limits, in memory (per server instance). Enough to stop a loop
// or a script from running up provider bills; not a security boundary.

export const ZEKE_LIMITS = {
  draft: { max: 20, windowMs: 60_000 },
  transcribe: { max: 8, windowMs: 10 * 60_000 },
  extract: { max: 6, windowMs: 10 * 60_000 },
} as const;

export type ZekeBucket = keyof typeof ZEKE_LIMITS;

const hits = new Map<string, number[]>();

export function rateLimit(bucket: ZekeBucket, wallet: string, now = Date.now()): void {
  const { max, windowMs } = ZEKE_LIMITS[bucket];
  const key = `${bucket}:${wallet}`;
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    throw new ApiError(429, "That's a lot of requests. Give Zeke a minute and try again.");
  }
  recent.push(now);
  hits.set(key, recent);
  // Keep the map from growing without bound.
  if (hits.size > 5_000) {
    for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k);
  }
}

/** Tests only. */
export function __resetZekeRateLimits() {
  hits.clear();
}
