import { describe, expect, it } from "vitest";
import { FUND_ACCESS_LABEL, FUND_POOLS, TOKENIZED_FUNDS, accessLine, fundById, minimumText, withinReach } from "@/lib/funds";
import { EARN_SHARIAH_LABEL, PRICED_POOLS } from "@/lib/yields";

describe("Tokenized funds: the list", () => {
  it("names a manager, what it holds and where to go for every fund", () => {
    expect(TOKENIZED_FUNDS.length).toBe(4);
    for (const f of TOKENIZED_FUNDS) {
      expect(f.symbol).toMatch(/^[A-Z]{4,6}$/);
      expect(f.name.length).toBeGreaterThan(8);
      expect(f.manager.length).toBeGreaterThan(2);
      expect(f.holds.length).toBeGreaterThan(10);
      // Every link leaves to the issuer over https. A fund nobody can reach
      // the prospectus for has no business being on the screen.
      expect(f.url).toMatch(/^https:\/\//);
      expect(f.pool).toMatch(/^[0-9a-f-]{36}$/);
    }
  });

  it("has no duplicate id or pool, so no fund is priced twice or listed twice", () => {
    expect(new Set(TOKENIZED_FUNDS.map((f) => f.id)).size).toBe(TOKENIZED_FUNDS.length);
    expect(new Set(FUND_POOLS).size).toBe(FUND_POOLS.length);
  });

  it("prices every fund through the one DeFiLlama pass the Earn screens already make", () => {
    for (const pool of FUND_POOLS) expect(PRICED_POOLS).toContain(pool);
    // And the union stays a set: a fund sharing a pool with a vault or venue
    // would otherwise cost a second request for the same number.
    expect(new Set(PRICED_POOLS).size).toBe(PRICED_POOLS.length);
  });

  it("finds a fund by id, and nothing by a made-up one", () => {
    expect(fundById("usdy")?.manager).toBe("Ondo");
    expect(fundById("buidl")?.manager).toBe("BlackRock");
    expect(fundById("sukuk")).toBeNull();
    expect(fundById("")).toBeNull();
  });

  it("holds no Shariah-compliant fund, because none exists on Solana", () => {
    // Searched every DeFiLlama Solana pool for sukuk, Islamic, Shariah and
    // halal on 14 Dec 2026: nothing. If one ever lists, this test should fail
    // and someone should go and add it.
    const words = /sukuk|islamic|shariah|sharia|halal/i;
    for (const f of TOKENIZED_FUNDS) {
      expect(`${f.name} ${f.manager} ${f.holds}`).not.toMatch(words);
    }
    // Each one pays coupon interest on government debt, so each is covered by
    // the same assessment we publish about our own Earn screen.
    expect(EARN_SHARIAH_LABEL).toContain("not Shariah-compliant");
  });
});

describe("Tokenized funds: who can actually buy", () => {
  it("counts exactly one fund an ordinary investor could reach", () => {
    const open = TOKENIZED_FUNDS.filter(withinReach);
    expect(open.map((f) => f.symbol)).toEqual(["USDY"]);
  });

  it("treats a qualified-purchaser fund as out of reach however small the minimum reads", () => {
    expect(withinReach({ access: "qualified" })).toBe(false);
    expect(withinReach({ access: "open" })).toBe(true);
  });

  it("leads with the minimum when there is one, because that is what decides it", () => {
    expect(accessLine({ access: "qualified", minimumUsd: 5_000_000 })).toBe("Qualified purchasers only · from $5m");
    expect(accessLine({ access: "qualified", minimumUsd: 100_000 })).toBe("Qualified purchasers only · from $100,000");
  });

  it("says 'no minimum' only for a fund that is actually open", () => {
    expect(accessLine({ access: "open", minimumUsd: null })).toBe("Open to eligible non-US investors · no minimum");
    // A qualified fund whose minimum we could not verify must not read as if
    // there were none: silence is not an invitation.
    expect(accessLine({ access: "qualified", minimumUsd: null })).toBe(FUND_ACCESS_LABEL.qualified);
    expect(accessLine({ access: "qualified", minimumUsd: null })).not.toContain("no minimum");
  });

  it("matches each listed fund to the access line it should show", () => {
    expect(accessLine(fundById("usdy")!)).toContain("no minimum");
    expect(accessLine(fundById("buidl")!)).toContain("$5m");
    expect(accessLine(fundById("ustb")!)).toContain("$100,000");
    expect(accessLine(fundById("vbill")!)).toBe("Qualified purchasers only");
  });
});

describe("minimumText", () => {
  it("groups thousands and shortens millions, so the line never wraps", () => {
    expect(minimumText(100_000)).toBe("$100,000");
    expect(minimumText(250_000)).toBe("$250,000");
    expect(minimumText(999_999)).toBe("$999,999");
    expect(minimumText(1_000_000)).toBe("$1m");
    expect(minimumText(5_000_000)).toBe("$5m");
    expect(minimumText(2_500_000)).toBe("$2.5m");
  });

  it("handles the small and the nonsensical without printing a lie", () => {
    expect(minimumText(0)).toBe("$0");
    expect(minimumText(999)).toBe("$999");
    expect(minimumText(1_000)).toBe("$1,000");
    expect(minimumText(Number.NaN)).toBe("—");
    expect(minimumText(-1)).toBe("—");
    expect(minimumText(Number.POSITIVE_INFINITY)).toBe("—");
  });
});
