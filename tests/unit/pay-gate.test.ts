import { describe, it, expect } from "vitest";
import { optionStates, defaultPick, pickedState, optionKey } from "@/components/pay/pay-review";
import type { PayOption, PayReview } from "@/server/orders";
import type { BalancesResponse } from "@/lib/client/hooks";

// Who can pay with what. The rule being pinned: a token the checks refuse
// is never a usable option, and the picker is keyed by mint rather than
// symbol - because once any token can pay, two options can call themselves
// USDC, and only one of them is the real one.

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const FAKE = "FAKEk3h7Xy9bqrsKzJm4pQw2vN8cRtY6uDgHjLnMpQ1a";

const quote = (mint: string, decimals = 6) => ({
  ok: true,
  totalSen: 1000,
  myrPerUsdc: "419000000",
  source: "CoinGecko" as const,
  asOf: "2026-12-15T04:00:00.000Z",
  stale: false,
  settle: { token: { symbol: "USDC" as const, mint: USDC, decimals: 6, tokenProgram: "T", name: "USD Coin", peg: "USD" as const, badge: "#2775CA" }, amountBase: "2387" },
  pay: { token: { symbol: "X", mint, decimals, tokenProgram: "T", name: "X", peg: "USD" as const }, estimateBase: "2387" },
  payRateMicro: "4190000",
  swap: true,
  checks: [],
});

const option = (over: Partial<PayOption> & { mint: string }): PayOption => ({
  symbol: "USDC",
  available: true,
  reason: null,
  quote: quote(over.mint) as PayOption["quote"],
  check: null,
  ...over,
});

const review = (options: PayOption[]) =>
  ({ shop: { slug: "s", name: "S", isDemo: true, table: "1" }, lines: [], totalSen: 1000, options, shopWallet: { ok: true, detail: "" } }) as unknown as PayReview;

const balances = (mint: string, base: string) =>
  ({ owner: "o", tokens: [{ symbol: "X", mint, decimals: 6, name: "X", base, sen: null }], totalSen: "0", myrPerUsdc: null, priceAsOf: null, priceStale: false }) as BalancesResponse;

describe("a token the checks refuse", () => {
  it("is never usable, however much of it you hold", () => {
    const o = option({ mint: FAKE, available: false, reason: "Looks like a token you can buy but not sell", quote: null, check: { verdict: "cant-use", headline: "Looks like a token you can buy but not sell" } });
    const [state] = optionStates(review([o]), balances(FAKE, "999999999999"));
    expect(state!.usable).toBe(false);
  });

  it("is never what the screen starts on", () => {
    const bad = option({ mint: FAKE, available: false, quote: null, check: { verdict: "cant-use", headline: "x" } });
    const good = option({ mint: USDC, symbol: "USDC" });
    expect(defaultPick(optionStates(review([bad, good]), balances(USDC, "999999")))).toBe(USDC);
  });

  it("is still not usable when the checks could not be run at all", () => {
    // Not knowing is not a yes.
    const o = option({ mint: FAKE, available: false, reason: "We couldn't check this token", quote: null, check: null });
    const [state] = optionStates(review([o]), balances(FAKE, "999999"));
    expect(state!.usable).toBe(false);
  });
});

describe("a token the checks only warn about", () => {
  it("is usable, because the warning is for the person to weigh", () => {
    const o = option({ mint: FAKE, symbol: "WIF", check: { verdict: "careful", headline: "Top 10 wallets hold 65%" } });
    const [state] = optionStates(review([o]), balances(FAKE, "999999"));
    expect(state!.usable).toBe(true);
  });
});

describe("resolving the pick back to an option", () => {
  // The bug this pins: defaultPick and the radio both speak optionKey (the
  // mint), but the screen looked the pick up by option.symbol. A mint never
  // equals a symbol, so nothing was ever found, the Pay button stayed
  // disabled, and the café checkout - the whole hero flow - could not be
  // completed. Caught by trying to settle a real devnet order.
  it("finds the option that defaultPick chose", () => {
    const states = optionStates(review([option({ mint: USDC, symbol: "USDC" })]), balances(USDC, "999999"));
    const pick = defaultPick(states);
    expect(pick).not.toBeNull();
    const current = pickedState(states, pick);
    expect(current).not.toBeNull();
    expect(current!.option.mint).toBe(USDC);
    expect(current!.usable).toBe(true);
  });

  it("does not match on symbol, so an impostor sharing a name is never resolved", () => {
    const real = option({ mint: USDC, symbol: "USDC" });
    const impostor = option({ mint: FAKE, symbol: "USDC", check: { verdict: "cant-use", headline: "x" }, available: false, quote: null });
    const states = optionStates(review([real, impostor]), balances(USDC, "999999"));
    // A bare symbol resolves to nothing: the key is the mint.
    expect(pickedState(states, "USDC")).toBeNull();
    expect(pickedState(states, FAKE)!.option.mint).toBe(FAKE);
    expect(pickedState(states, USDC)!.option.mint).toBe(USDC);
  });

  it("every option is reachable by its own key", () => {
    const states = optionStates(review([option({ mint: USDC, symbol: "USDC" }), option({ mint: FAKE, symbol: "WIF" })]), balances(USDC, "999999"));
    for (const s of states) {
      expect(pickedState(states, optionKey(s.option))).toBe(s);
    }
  });

  it("resolves nothing when nothing is picked", () => {
    const states = optionStates(review([option({ mint: USDC, symbol: "USDC" })]), balances(USDC, "999999"));
    expect(pickedState(states, null)).toBeNull();
  });
});

describe("the picker is keyed by mint", () => {
  it("tells two tokens with the same symbol apart", () => {
    const real = option({ mint: USDC, symbol: "USDC" });
    const impostor = option({ mint: FAKE, symbol: "USDC", check: { verdict: "cant-use", headline: "x" }, available: false, quote: null });
    const states = optionStates(review([real, impostor]), balances(USDC, "999999"));
    expect(states.map((s) => s.option.mint)).toEqual([USDC, FAKE]);
    // The real one is picked, not whichever shares the name.
    expect(defaultPick(states)).toBe(USDC);
  });

  it("falls back to nothing when no option can pay", () => {
    const broke = option({ mint: USDC, symbol: "USDC" });
    expect(defaultPick(optionStates(review([broke]), balances(USDC, "0")))).toBeNull();
  });
});

describe("affordability", () => {
  it("a token you hold too little of is not usable", () => {
    const o = option({ mint: FAKE, symbol: "WIF", check: { verdict: "looks-ok", headline: null } });
    const [state] = optionStates(review([o]), balances(FAKE, "1"));
    expect(state!.affordable).toBe(false);
    expect(state!.usable).toBe(false);
  });
});
