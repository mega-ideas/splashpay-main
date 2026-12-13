import "server-only";
import { NO_YIELD, PRICED_POOLS, VAULTS, summariseChart, type LlamaPoint, type VaultYield, type YieldsResponse } from "@/lib/yields";

// DeFiLlama yields for the Explore vaults (display only, never used in a
// transaction). One small chart request per pool (yields.llama.fi/chart/<pool>,
// checked 5 Dec 2026) instead of the 10 MB /pools dump. Cached an hour in
// memory; if DeFiLlama fails, the last good answer is served and marked stale.
// With no good answer at all, the rates are null and the UI says
// "unavailable".

const BASE = "https://yields.llama.fi";
const FRESH_MS = 60 * 60_000;
const TIMEOUT_MS = 10_000;

interface Entry {
  at: number;
  value: VaultYield;
}

const lastGood = new Map<string, Entry>();
let inflight: Promise<YieldsResponse> | null = null;

async function fetchPool(pool: string): Promise<VaultYield | null> {
  try {
    const res = await fetch(`${BASE}/chart/${encodeURIComponent(pool)}`, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { status?: string; data?: LlamaPoint[] };
    if (!Array.isArray(body.data)) return null;
    const y = summariseChart(body.data);
    return y.apyBps === null && y.apy30dBps === null ? null : y;
  } catch {
    return null;
  }
}

async function load(): Promise<YieldsResponse> {
  const now = Date.now();
  let stale = false;
  let any = false;

  // One pass over every priced pool - the vaults and the Earn-more venues
  // share pools (Jupiter Lend USDC is in both), so pricing the union keeps it
  // to one request each.
  const rates: Record<string, VaultYield> = {};
  await Promise.all(
    PRICED_POOLS.map(async (pool) => {
      const cached = lastGood.get(pool);
      if (cached && now - cached.at < FRESH_MS) {
        any = true;
        rates[pool] = cached.value;
        return;
      }
      const fresh = await fetchPool(pool);
      if (fresh) {
        lastGood.set(pool, { at: now, value: fresh });
        any = true;
        rates[pool] = fresh;
        return;
      }
      if (cached) {
        stale = true;
        any = true;
        rates[pool] = cached.value;
        return;
      }
      rates[pool] = NO_YIELD;
    }),
  );

  const rows = VAULTS.map((v) => ({ ...v, ...(rates[v.pool] ?? NO_YIELD) }));
  return { vaults: rows, rates, available: any, stale, source: "DeFiLlama", asOf: new Date(now).toISOString() };
}

/** All Explore vaults with DeFiLlama rates (or nulls). Never throws. */
export async function getVaultYields(): Promise<YieldsResponse> {
  // Collapse concurrent requests into one round of fetches.
  if (!inflight) inflight = load().finally(() => (inflight = null));
  return inflight;
}

/**
 * One DeFiLlama pool outside the Explore list (Stake SOL's JupSOL pool), with
 * the same hour cache and last-good fallback. Null when DeFiLlama has never
 * answered. Never throws.
 */
export async function getPoolYield(pool: string): Promise<{ value: VaultYield; stale: boolean } | null> {
  const now = Date.now();
  const cached = lastGood.get(pool);
  if (cached && now - cached.at < FRESH_MS) return { value: cached.value, stale: false };
  const fresh = await fetchPool(pool);
  if (fresh) {
    lastGood.set(pool, { at: now, value: fresh });
    return { value: fresh, stale: false };
  }
  return cached ? { value: cached.value, stale: true } : null;
}

export function __resetYieldsCache() {
  lastGood.clear();
  inflight = null;
}
