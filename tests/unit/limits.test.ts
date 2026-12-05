import { describe, expect, it } from "vitest";
import { checkDailyCap, dailyCapSen, startOfMytDay, UNVERIFIED_DAILY_CAP_SEN } from "@/lib/limits";

describe("daily cap (spec 5.7b)", () => {
  it("allows up to the cap and blocks past it with the Verify once message", () => {
    expect(checkDailyCap(100_000n, 50_000n, UNVERIFIED_DAILY_CAP_SEN)).toEqual({ ok: true, leftSen: 50_000n });
    const r = checkDailyCap(100_000n, 50_001n, UNVERIFIED_DAILY_CAP_SEN);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toContain("Verify once (coming soon)");
    expect(checkDailyCap(200_000n, 1n, UNVERIFIED_DAILY_CAP_SEN)).toMatchObject({ ok: false, leftSen: 0n });
  });

  it("is RM 1,500 on devnet and RM 200 on mainnet during judging", () => {
    expect(dailyCapSen("devnet")).toBe(150_000n);
    expect(dailyCapSen("mainnet-beta")).toBe(20_000n);
  });

  it("starts the day at midnight Malaysia time", () => {
    // 01:30 MYT on 5 Dec = 17:30 UTC on 4 Dec; the day began at 16:00 UTC on 4 Dec.
    expect(startOfMytDay(new Date("2026-12-04T17:30:00Z")).toISOString()).toBe("2026-12-04T16:00:00.000Z");
    // 23:59 MYT on 5 Dec = 15:59 UTC on 5 Dec; same day.
    expect(startOfMytDay(new Date("2026-12-05T15:59:00Z")).toISOString()).toBe("2026-12-04T16:00:00.000Z");
  });
});
