import { afterEach, describe, expect, it, vi } from "vitest";
import { DRAFT_TTL_MS, isExpired, msUntilExpiry, openDrafts, type ZekeDraft } from "@/lib/zeke/draft";

// The draft card switches itself to "Expired" when its 10-minute window ends:
// it waits msUntilExpiry with a timer. openDrafts is what comes back after a reload.

const NOW = Date.parse("2026-12-05T12:00:00Z");
const draft = (over: Partial<ZekeDraft> = {}): ZekeDraft => ({
  id: "zd_00000000000000000001",
  kind: "send",
  to: { handle: "aisyah", address: "H6s2A9QosWHnPxe2kPZV3Luop6YVqx3TNdYqzgR1n64U" },
  amountSen: "5000",
  note: null,
  source: "typed",
  saved: true,
  expiresAt: new Date(NOW + DRAFT_TTL_MS).toISOString(),
  status: "draft",
  createdAt: new Date(NOW).toISOString(),
  ...over,
});

afterEach(() => {
  vi.useRealTimers();
});

describe("msUntilExpiry", () => {
  it("is the time left, never negative", () => {
    expect(msUntilExpiry(draft(), NOW)).toBe(DRAFT_TTL_MS);
    expect(msUntilExpiry(draft(), NOW + 4 * 60_000)).toBe(6 * 60_000);
    expect(msUntilExpiry(draft(), NOW + DRAFT_TTL_MS)).toBe(0);
    expect(msUntilExpiry(draft(), NOW + DRAFT_TTL_MS + 5_000)).toBe(0);
  });

  it("a broken expiry counts as already expired", () => {
    expect(msUntilExpiry(draft({ expiresAt: "not a date" }), NOW)).toBe(0);
    expect(isExpired(draft({ expiresAt: "not a date" }), NOW)).toBe(true);
  });

  it("stays within what setTimeout can wait", () => {
    expect(msUntilExpiry(draft({ expiresAt: new Date(NOW + 90 * 86_400_000).toISOString() }), NOW)).toBe(2 ** 31 - 1);
  });

  it("a timer set for it fires exactly when the draft expires, not before", () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW + 3 * 60_000);
    const d = draft();
    const onExpire = vi.fn();
    setTimeout(onExpire, msUntilExpiry(d));
    vi.advanceTimersByTime(7 * 60_000 - 1);
    expect(onExpire).not.toHaveBeenCalled();
    expect(isExpired(d)).toBe(false);
    vi.advanceTimersByTime(1);
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(isExpired(d)).toBe(true);
  });

  it("a draft restored after its window fires straight away", () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW + DRAFT_TTL_MS + 1);
    const onExpire = vi.fn();
    setTimeout(onExpire, msUntilExpiry(draft()));
    vi.advanceTimersByTime(0);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });
});

describe("openDrafts", () => {
  it("keeps open, unexpired drafts, oldest first", () => {
    const a = draft({ id: "zd_a", createdAt: new Date(NOW - 60_000).toISOString() });
    const b = draft({ id: "zd_b", createdAt: new Date(NOW - 120_000).toISOString() });
    const done = draft({ id: "zd_done", status: "approved" });
    const cancelled = draft({ id: "zd_x", status: "rejected" });
    const old = draft({ id: "zd_old", expiresAt: new Date(NOW - 1).toISOString() });
    expect(openDrafts([a, done, old, b, cancelled], NOW).map((d) => d.id)).toEqual(["zd_b", "zd_a"]);
  });
});
