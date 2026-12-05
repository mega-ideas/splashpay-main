import { describe, expect, it } from "vitest";
import { MAX_PRICE_GAP_BPS, MIN_LIQUIDITY_USD, MIN_VALUE_SEN, checkConvertChange, convertOffer, quoteAgrees } from "@/lib/convert";

describe("convert offers", () => {
  it("offers a priced token with real liquidity worth at least RM 1", () => {
    expect(convertOffer({ liquidityUsd: MIN_LIQUIDITY_USD, valueSen: MIN_VALUE_SEN })).toEqual({ ok: true });
  });
  it("hides tokens CoinGecko can't price", () => {
    expect(convertOffer({ liquidityUsd: 10_000_000n, valueSen: null })).toEqual({ ok: false, why: "unpriced" });
  });
  it("hides thin or unknown liquidity", () => {
    expect(convertOffer({ liquidityUsd: MIN_LIQUIDITY_USD - 1n, valueSen: 10_000n })).toEqual({ ok: false, why: "illiquid" });
    expect(convertOffer({ liquidityUsd: null, valueSen: 10_000n })).toEqual({ ok: false, why: "illiquid" });
  });
  it("hides dust", () => {
    expect(convertOffer({ liquidityUsd: 10_000_000n, valueSen: MIN_VALUE_SEN - 1n })).toEqual({ ok: false, why: "dust" });
  });
});

describe("Jupiter vs CoinGecko", () => {
  const expected = 10_000_000n; // 10 USDC
  const edge = (expected * BigInt(MAX_PRICE_GAP_BPS)) / 10_000n;
  it("agrees within the allowed gap either way", () => {
    expect(quoteAgrees(expected - edge, expected)).toBe(true);
    expect(quoteAgrees(expected + edge, expected)).toBe(true);
  });
  it("disagrees beyond it", () => {
    expect(quoteAgrees(expected - edge - 1n, expected)).toBe(false);
    expect(quoteAgrees(expected + edge + 1n, expected)).toBe(false);
  });
  it("never agrees with a zero expectation", () => {
    expect(quoteAgrees(1n, 0n)).toBe(false);
  });
});

describe("the simulated swap", () => {
  it("passes when USDC rises by at least the minimum", () => {
    expect(checkConvertChange(5n, 105n, 100n)).toEqual({ ok: true });
  });
  it("fails when less USDC landed in the user's account", () => {
    expect(checkConvertChange(5n, 104n, 100n).ok).toBe(false);
    expect(checkConvertChange(5n, 5n, 1n).ok).toBe(false);
  });
});
