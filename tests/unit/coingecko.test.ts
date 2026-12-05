import { afterEach, describe, expect, it, vi } from "vitest";
import { PriceUnavailableError, __resetCoinGeckoCache, cgFetch, cgPeek, coolDownMs } from "@/server/coingecko";

// The shared CoinGecko client: cache length per path, last-good fallback and
// the back-off after a 429 that keeps Market from hammering the keyless API.

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  __resetCoinGeckoCache();
});

describe("cgFetch", () => {
  it("serves from cache within the TTL and asks again after it", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const fetch = vi.fn(async () => Response.json({ n: fetch.mock.calls.length }));
    vi.stubGlobal("fetch", fetch);
    expect((await cgFetch<{ n: number }>("/a", { ttlMs: 60_000 })).value.n).toBe(1);
    vi.advanceTimersByTime(50_000);
    expect((await cgFetch<{ n: number }>("/a", { ttlMs: 60_000 })).value.n).toBe(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(11_000);
    expect((await cgFetch<{ n: number }>("/a", { ttlMs: 60_000 })).value.n).toBe(2);
  });

  it("asks once for concurrent callers", async () => {
    const fetch = vi.fn(async () => Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetch);
    await Promise.all([cgFetch("/b"), cgFetch("/b"), cgFetch("/b")]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("after a 429 backs off for every path: last good if there is one, else unavailable, no calls", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    let limited = false;
    const fetch = vi.fn(async () => (limited ? new Response("slow down", { status: 429, headers: { "retry-after": "20" } }) : Response.json({ ok: 1 })));
    vi.stubGlobal("fetch", fetch);
    await cgFetch("/good");
    vi.advanceTimersByTime(46_000);
    limited = true;

    await expect(cgFetch("/new")).rejects.toBeInstanceOf(PriceUnavailableError);
    expect(fetch).toHaveBeenCalledTimes(2);

    // During the back-off: the last good value, marked stale, without a call.
    const r = await cgFetch("/good");
    expect(r.stale).toBe(true);
    await expect(cgFetch("/other")).rejects.toBeInstanceOf(PriceUnavailableError);
    expect(fetch).toHaveBeenCalledTimes(2);

    // After Retry-After, it asks again.
    vi.advanceTimersByTime(21_000);
    limited = false;
    expect((await cgFetch("/other")).stale).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("peeks at the cache without calling CoinGecko", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const fetch = vi.fn(async () => Response.json([1]));
    vi.stubGlobal("fetch", fetch);
    expect(cgPeek("/c")).toBeNull();
    await cgFetch("/c");
    expect(cgPeek("/c", 60_000)).toMatchObject({ value: [1], fresh: true });
    vi.advanceTimersByTime(61_000);
    expect(cgPeek("/c", 60_000)).toMatchObject({ value: [1], fresh: false });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reads Retry-After within sane bounds", () => {
    expect(coolDownMs(null)).toBe(30_000);
    expect(coolDownMs("20")).toBe(20_000);
    expect(coolDownMs("1")).toBe(5_000);
    expect(coolDownMs("3600")).toBe(60_000);
    expect(coolDownMs("Wed, 21 Oct 2026 07:28:00 GMT")).toBe(30_000);
  });
});
