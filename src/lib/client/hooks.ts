"use client";

import { useCallback, useEffect, useState } from "react";

export interface Loadable<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/** Small fetch hook: JSON, abortable, optional polling. */
export function useJson<T>(url: string | null, opts: { refreshMs?: number; headers?: Record<string, string> } = {}): Loadable<T> {
  const headerKey = JSON.stringify(opts.headers ?? {});
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!url) return;
    const ctrl = new AbortController();
    fetch(url, { signal: ctrl.signal, cache: "no-store", headers: JSON.parse(headerKey) as Record<string, string> })
      .then(async (r) => {
        const body = (await r.json().catch(() => ({}))) as T & { error?: string };
        if (!r.ok) throw new Error(body.error ?? `Request failed (${r.status})`);
        setData(body);
        setError(null);
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Request failed");
      });
    return () => ctrl.abort();
  }, [url, tick, headerKey]);

  useEffect(() => {
    if (!url || !opts.refreshMs) return;
    const id = window.setInterval(reload, opts.refreshMs);
    return () => window.clearInterval(id);
  }, [url, opts.refreshMs, reload]);

  const loading = Boolean(url) && data === null && error === null;
  return { data, error, loading, reload };
}

export interface BalancesResponse {
  owner: string;
  tokens: Array<{ symbol: string; mint: string; decimals: number; name: string; base: string; sen: string | null }>;
  /** Tokens held beyond the allowlist, priced and checked. Absent on older responses. */
  others?: Array<{
    mint: string;
    tokenProgram: string;
    symbol: string | null;
    name: string | null;
    decimals: number;
    base: string;
    sen: string | null;
    imageUrl: string | null;
    verdict: "cant-use" | "careful" | "looks-ok" | null;
    headline: string | null;
  }>;
  totalSen: string;
  myrPerUsdc: string | null;
  priceAsOf: string | null;
  priceStale: boolean;
}

export function useBalances(owner: string | null) {
  return useJson<BalancesResponse>(owner ? `/api/balances?owner=${owner}` : null, { refreshMs: 20_000 });
}

export interface PricesResponse {
  myrPerUsdc: string;
  myrPerUsdt: string;
  asOf: string;
  stale: boolean;
  images: Record<string, string>;
}

export function usePrices() {
  return useJson<PricesResponse>("/api/prices", { refreshMs: 60_000 });
}

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(data.error ?? `Request failed (${r.status})`);
  return data;
}
