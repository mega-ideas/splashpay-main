import { describe, expect, it } from "vitest";
import {
  SPOT_MAX_SEN,
  SPOT_MIN_LIQUIDITY_USD,
  SPOT_MIN_SEN,
  checkSpotChange,
  senToCoinBase,
  spotQuoteAgrees,
  spotRefusal,
  spotTradable,
  valueInSen,
} from "@/lib/spot";
import { RATE_SCALE } from "@/lib/money";

// Spot money math and the guards that decide whether a trade may happen at
// all. Everything here is integers in base units; a float anywhere in this
// path would lose sen on a large trade, so the tests check exact values
// rather than approximate ones.

/** RM 500.00 per whole coin, in the 1e8 fixed point the price feed uses. */
const RM500 = 500n * RATE_SCALE;

describe("senToCoinBase", () => {
  it("converts a sum in sen to base units at the quoted price", () => {
    // RM 50.00 of a RM 500 coin with 9 decimals = 0.1 coin = 1e8 base units.
    expect(senToCoinBase(5_000n, RM500, 9)).toBe(100_000_000n);
    // RM 500.00 buys exactly one whole coin.
    expect(senToCoinBase(50_000n, RM500, 9)).toBe(1_000_000_000n);
  });

  it("round-trips against valueInSen", () => {
    const base = senToCoinBase(2_500n, RM500, 6);
    expect(valueInSen(base, 6, RM500)).toBe(2_500n);
  });

  it("returns zero rather than dividing by a missing price", () => {
    expect(senToCoinBase(5_000n, 0n, 9)).toBe(0n);
    expect(senToCoinBase(5_000n, -1n, 9)).toBe(0n);
  });

  it("truncates instead of rounding up, so a trade never overspends", () => {
    // A price that does not divide evenly must not produce more base units
    // than the sen actually buys.
    const base = senToCoinBase(333n, 7n * RATE_SCALE, 6);
    expect(valueInSen(base, 6, 7n * RATE_SCALE)).toBeLessThanOrEqual(333n);
  });
});

describe("spotTradable", () => {
  const liquid = { liquidityUsd: SPOT_MIN_LIQUIDITY_USD, valueSen: 5_000n };

  it("allows a liquid coin inside the limits", () => {
    expect(spotTradable(liquid)).toEqual({ ok: true });
  });

  it("refuses a coin CoinGecko cannot price", () => {
    expect(spotTradable({ ...liquid, valueSen: null })).toEqual({ ok: false, why: "unpriced" });
  });

  it("refuses thin liquidity, including when it is unknown", () => {
    expect(spotTradable({ ...liquid, liquidityUsd: SPOT_MIN_LIQUIDITY_USD - 1n })).toEqual({ ok: false, why: "illiquid" });
    expect(spotTradable({ ...liquid, liquidityUsd: null })).toEqual({ ok: false, why: "illiquid" });
  });

  it("refuses dust below RM 1 and anything over the cap", () => {
    expect(spotTradable({ ...liquid, valueSen: SPOT_MIN_SEN - 1n })).toEqual({ ok: false, why: "dust" });
    expect(spotTradable({ ...liquid, valueSen: SPOT_MAX_SEN + 1n })).toEqual({ ok: false, why: "too-big" });
  });

  it("treats the limits themselves as allowed", () => {
    expect(spotTradable({ ...liquid, valueSen: SPOT_MIN_SEN }).ok).toBe(true);
    expect(spotTradable({ ...liquid, valueSen: SPOT_MAX_SEN }).ok).toBe(true);
  });

  it("gives every refusal a sentence, and never names a partner", () => {
    for (const why of ["unpriced", "illiquid", "dust", "too-big"] as const) {
      const text = spotRefusal(why);
      expect(text.length).toBeGreaterThan(10);
      expect(text).not.toMatch(/Shariah compliant/i);
    }
  });
});

describe("spotQuoteAgrees", () => {
  it("accepts Jupiter within 3% of CoinGecko, either way", () => {
    expect(spotQuoteAgrees(10_000n, 10_000n)).toBe(true);
    expect(spotQuoteAgrees(9_700n, 10_000n)).toBe(true);
    expect(spotQuoteAgrees(10_300n, 10_000n)).toBe(true);
  });

  it("refuses a gap wider than 3%", () => {
    expect(spotQuoteAgrees(9_699n, 10_000n)).toBe(false);
    expect(spotQuoteAgrees(10_301n, 10_000n)).toBe(false);
  });

  it("refuses rather than divides when there is nothing to compare against", () => {
    expect(spotQuoteAgrees(10_000n, 0n)).toBe(false);
    expect(spotQuoteAgrees(10_000n, -5n)).toBe(false);
  });
});

describe("checkSpotChange", () => {
  it("passes when the proceeds land in the account", () => {
    expect(checkSpotChange(0n, 1_000n, 1_000n, "SOL")).toEqual({ ok: true });
    expect(checkSpotChange(500n, 1_600n, 1_000n, "SOL")).toEqual({ ok: true });
  });

  it("fails when less than the minimum arrives, and names the coin", () => {
    const r = checkSpotChange(0n, 999n, 1_000n, "SOL");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toContain("SOL");
      // The user needs to know their money did not move.
      expect(r.reason).toContain("Nothing was sent");
    }
  });

  it("fails when the balance does not move at all - the routed-elsewhere case", () => {
    expect(checkSpotChange(2_000n, 2_000n, 1n, "USDC").ok).toBe(false);
  });
});
