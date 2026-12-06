import { describe, expect, it } from "vitest";
import type { ActivityItem } from "@/lib/activity";
import { editHref, pickPayToken, senToDecimal, spendingThisWeek, startOfMytWeek } from "@/lib/zeke/insights";

// The draft card's token and low-balance warning, the Edit link to Send, and
// the read-only "Spending this week" answer.

describe("pickPayToken", () => {
  const rows = [
    { symbol: "USDC", base: "25000000", sen: "10475" }, // RM 104.75
    { symbol: "MYRC", base: "60000000", sen: "6000" }, // RM 60.00
  ];

  it("the biggest balance that covers the amount", () => {
    expect(pickPayToken(rows, 5000n)).toEqual({ symbol: "USDC", covered: true, low: false });
    expect(pickPayToken(rows, 10475n)).toEqual({ symbol: "USDC", covered: true, low: false });
  });

  it("low when no single balance covers it (a send uses one token)", () => {
    expect(pickPayToken(rows, 15000n)).toEqual({ symbol: "USDC", covered: false, low: true });
    expect(pickPayToken([], 100n)).toEqual({ symbol: "USDC", covered: false, low: true });
  });

  it("never warns when a balance has no RM price (we don't know)", () => {
    expect(pickPayToken([{ symbol: "USDC", base: "1000000", sen: null }], 5000n)).toMatchObject({ covered: false, low: false });
  });

  it("only tokens this network allows", () => {
    expect(pickPayToken(rows, 5000n, ["MYRC"])).toEqual({ symbol: "MYRC", covered: true, low: false });
  });
});

describe("Edit link", () => {
  it("prefills Send with to, rm and token", () => {
    expect(senToDecimal(5000n)).toBe("50.00");
    expect(senToDecimal(100_005n)).toBe("1000.05");
    expect(senToDecimal(7n)).toBe("0.07");
    expect(editHref("aisyah", "5000", "MYRC")).toBe("/send?to=aisyah&rm=50.00&token=MYRC");
    expect(editHref("aisyah", 1250n)).toBe("/send?to=aisyah&rm=12.50");
  });
});

describe("startOfMytWeek", () => {
  it("is Monday 00:00 in Malaysia (UTC+8)", () => {
    // Saturday 5 Dec 2026, 20:00 MYT -> Monday 30 Nov 00:00 MYT = 29 Nov 16:00 UTC.
    expect(startOfMytWeek(new Date("2026-12-05T12:00:00Z")).toISOString()).toBe("2026-11-29T16:00:00.000Z");
    // Monday 7 Dec 01:00 MYT is already the new week.
    expect(startOfMytWeek(new Date("2026-12-06T17:00:00Z")).toISOString()).toBe("2026-12-06T16:00:00.000Z");
    // Sunday 6 Dec 23:59 MYT still belongs to the week of 30 Nov.
    expect(startOfMytWeek(new Date("2026-12-06T15:59:00Z")).toISOString()).toBe("2026-11-29T16:00:00.000Z");
  });
});

describe("spendingThisWeek", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  const sent = (at: string, who: string, sen: string | null): ActivityItem => ({
    kind: "sent",
    at,
    id: `tx_${at}`,
    who,
    symbol: "USDC",
    decimals: 6,
    amountBase: "1",
    sen,
    txSig: null,
  });
  const order = (at: string, name: string, totalSen: number): ActivityItem =>
    ({ kind: "order", at, order: { status: "paid", totalSen, shop: { slug: "x", name, isDemo: true } } }) as unknown as ActivityItem;

  it("adds up sends and café payments this week; the top 3, biggest first", () => {
    const r = spendingThisWeek(
      [
        sent("2026-12-04T10:00:00Z", "@aisyah", "5000"),
        sent("2026-12-03T10:00:00Z", "@ben", "1200"),
        order("2026-12-02T10:00:00Z", "Kopi Demo", 1850),
        order("2026-12-01T10:00:00Z", "Teh Demo", 900),
        // Last week, money in and cash-outs don't count.
        sent("2026-11-28T10:00:00Z", "@old", "99999"),
        { kind: "received", at: "2026-12-04T11:00:00Z", id: "r", who: "@x", symbol: "USDC", decimals: 6, amountBase: "1", sen: "7000", txSig: null },
        { kind: "cashout", at: "2026-12-04T11:00:00Z", id: "c", who: "My Hata", symbol: "USDC", decimals: 6, amountBase: "1", sen: "8000", txSig: null },
      ],
      now,
    );
    expect(r.sentSen).toBe(6200n);
    expect(r.paidSen).toBe(2750n);
    expect(r.totalSen).toBe(8950n);
    expect(r.top.map((t) => [t.who, t.sen])).toEqual([
      ["@aisyah", 5000n],
      ["Kopi Demo", 1850n],
      ["@ben", 1200n],
    ]);
    expect(r.unpriced).toBe(0);
  });

  it("counts sends with no RM price separately instead of guessing", () => {
    const r = spendingThisWeek([sent("2026-12-04T10:00:00Z", "@aisyah", null)], now);
    expect(r.totalSen).toBe(0n);
    expect(r.top).toEqual([]);
    expect(r.unpriced).toBe(1);
  });
});
