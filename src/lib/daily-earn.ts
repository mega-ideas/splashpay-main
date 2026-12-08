import { z } from "zod";

// "Earned today" and "since your last visit" on Grow: estimates in USDC base
// units (6 decimals) at today's variable rate, integer maths only. They're
// estimates, not balances: the position Jupiter Lend reports stays the truth.

const DAY_MS = 86_400_000n;
const MAX_DAYS = 365n;

/** USDC base units a position earns in one day at this yearly rate (year / 365), rounded down. */
export function perDayBase(positionBase: bigint, rateBps: number): bigint {
  if (positionBase <= 0n || !Number.isFinite(rateBps) || rateBps <= 0) return 0n;
  return (positionBase * BigInt(Math.round(rateBps))) / (10_000n * 365n);
}

/** What `perDay` adds up to between two moments, rounded down; never negative, at most a year. */
export function accruedBase(perDay: bigint, fromMs: number, toMs: number): bigint {
  if (perDay <= 0n || !Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) return 0n;
  let ms = BigInt(Math.floor(toMs - fromMs));
  if (ms > MAX_DAYS * DAY_MS) ms = MAX_DAYS * DAY_MS;
  return (perDay * ms) / DAY_MS;
}

/** Midnight today in a zone with a fixed UTC offset (Malaysia: +8 h, no daylight saving). */
export function startOfDayMs(nowMs: number, offsetSec = 8 * 3600): number {
  const local = nowMs + offsetSec * 1000;
  return local - (((local % 86_400_000) + 86_400_000) % 86_400_000) - offsetSec * 1000;
}

/** Last Grow visit, kept on this device only. */
export const EARN_SEEN_KEY = "splashz-earn-seen:v1";
const seenSchema = z.object({ at: z.number().int().positive(), positionBase: z.string().regex(/^\d{1,30}$/) });
export type EarnSeen = { at: number; positionBase: bigint };

export function parseSeen(raw: string | null): EarnSeen | null {
  if (!raw) return null;
  try {
    const r = seenSchema.safeParse(JSON.parse(raw));
    return r.success ? { at: r.data.at, positionBase: BigInt(r.data.positionBase) } : null;
  } catch {
    return null;
  }
}

export function serializeSeen(s: EarnSeen): string {
  return JSON.stringify({ at: s.at, positionBase: s.positionBase.toString() });
}

/**
 * Estimated earnings since the last visit. Only money that was in Earn the
 * whole time counts (the smaller of then and now), so a deposit never shows
 * up as earnings. Null when there's no earlier visit or it's under a minute.
 */
export function sinceLastVisitBase(seen: EarnSeen | null, positionBase: bigint, rateBps: number, nowMs: number): bigint | null {
  if (!seen || nowMs - seen.at < 60_000) return null;
  const held = seen.positionBase < positionBase ? seen.positionBase : positionBase;
  return accruedBase(perDayBase(held, rateBps), seen.at, nowMs);
}
