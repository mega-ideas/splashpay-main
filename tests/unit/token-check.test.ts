import { describe, it, expect } from "vitest";
import { verdict, RULES, STABLECOIN_MINTS, type TokenCheck } from "@/server/token-check";
import { tokenByMint, tokensFor } from "@/lib/solana/tokens";

// This function decides whether a slide-to-pay is enabled, so every rule gets
// a test and so does every "unknown". The rule that matters most is that a
// missing field counts against a token: a token CoinGecko knows nothing about
// is exactly the kind to be careful with, so silence must never read as safe.

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

/** A token that passes everything: the baseline each test breaks one way. */
const clean = (over: Partial<TokenCheck> = {}): TokenCheck => ({
  mint: "So11111111111111111111111111111111111111112",
  checkedMint: "So11111111111111111111111111111111111111112",
  name: "Test",
  symbol: "TEST",
  mintAuthority: "no",
  freezeAuthority: "no",
  honeypot: "no",
  gtScore: 80,
  holdersCount: 10_000,
  top10Pct: 38,
  liquidityUsd: 4_000_000,
  oldestPoolDays: 400,
  sellSharePct: 44,
  poolCount: 3,
  isStablecoin: false,
  asOf: "2026-12-15T00:00:00.000Z",
  stale: false,
  ...over,
});

const line = (c: TokenCheck, id: string) => verdict(c).lines.find((l) => l.id === id);

describe("a token that passes everything", () => {
  it("looks OK", () => {
    expect(verdict(clean()).verdict).toBe("looks-ok");
  });

  it("says so in plain words, with no jargon", () => {
    const text = verdict(clean()).lines.map((l) => l.text).join(" ");
    for (const word of ["slippage", "ATA", "mint authority", "liquidity pool", "honeypot", "RPC", "PnL"]) {
      expect(text.toLowerCase()).not.toContain(word.toLowerCase());
    }
  });
});

describe("can't use", () => {
  it("a token you can buy but not sell", () => {
    const v = verdict(clean({ honeypot: "yes" }));
    expect(v.verdict).toBe("cant-use");
    expect(v.lines[0]!.text).toBe("Looks like a token you can buy but not sell");
  });

  it("nowhere to trade it", () => {
    expect(verdict(clean({ poolCount: 0, liquidityUsd: null })).verdict).toBe("cant-use");
  });

  it("too little depth to get out", () => {
    expect(verdict(clean({ liquidityUsd: RULES.minLiquidityUsd - 1 })).verdict).toBe("cant-use");
    expect(verdict(clean({ liquidityUsd: RULES.minLiquidityUsd })).verdict).toBe("looks-ok");
  });

  it("someone can freeze it", () => {
    expect(verdict(clean({ freezeAuthority: "yes" })).verdict).toBe("cant-use");
  });
});

describe("the stablecoin exception", () => {
  it("a regulated stablecoin keeping freeze is information, not a red flag", () => {
    const v = verdict(clean({ mint: USDC, isStablecoin: true, freezeAuthority: "yes" }));
    expect(v.verdict).toBe("looks-ok");
    expect(line(clean({ isStablecoin: true, freezeAuthority: "yes" }), "freeze")!.text).toBe(
      "The issuer can freeze this coin, as with all regulated stablecoins",
    );
  });

  it("does not extend to any other token that can be frozen", () => {
    expect(verdict(clean({ isStablecoin: false, freezeAuthority: "yes" })).verdict).toBe("cant-use");
  });

  it("the allowlist is the app's own verified mints, not a retyped copy", () => {
    // Deriving it from tokensFor() is what stops a mistyped address from
    // quietly excusing some other token the two checks that catch a rug.
    const mints = new Set(tokensFor("mainnet-beta").map((t) => t.mint));
    expect(STABLECOIN_MINTS).toEqual(mints);
    expect(STABLECOIN_MINTS.has(USDC)).toBe(true);
  });

  it("holds no mint the app cannot otherwise account for", () => {
    for (const mint of STABLECOIN_MINTS) {
      expect(tokenByMint("mainnet-beta", mint)).toBeDefined();
    }
  });
});

describe("careful", () => {
  it("more can still be created", () => {
    expect(verdict(clean({ mintAuthority: "yes" })).verdict).toBe("careful");
  });

  it("a few wallets hold most of it", () => {
    expect(verdict(clean({ top10Pct: RULES.maxTop10Pct + 0.1 })).verdict).toBe("careful");
    expect(verdict(clean({ top10Pct: RULES.maxTop10Pct })).verdict).toBe("looks-ok");
  });

  it("it has barely started trading", () => {
    expect(verdict(clean({ oldestPoolDays: RULES.minPoolAgeDays - 0.1 })).verdict).toBe("careful");
    expect(verdict(clean({ oldestPoolDays: RULES.minPoolAgeDays })).verdict).toBe("looks-ok");
  });

  it("most trades are people leaving", () => {
    expect(verdict(clean({ sellSharePct: RULES.maxSellSharePct + 0.1 })).verdict).toBe("careful");
    expect(verdict(clean({ sellSharePct: RULES.maxSellSharePct })).verdict).toBe("looks-ok");
  });

  it("CoinGecko scores it low", () => {
    expect(verdict(clean({ gtScore: RULES.minGtScore - 0.1 })).verdict).toBe("careful");
    expect(verdict(clean({ gtScore: RULES.minGtScore })).verdict).toBe("looks-ok");
  });
});

describe("a missing field is never safe", () => {
  const unknowns: Array<[string, Partial<TokenCheck>]> = [
    ["can you sell it", { honeypot: "unknown" }],
    ["freezing", { freezeAuthority: "unknown" }],
    ["supply", { mintAuthority: "unknown" }],
    ["holders", { top10Pct: null }],
    ["age", { oldestPoolDays: null }],
    ["selling", { sellSharePct: null }],
    ["score", { gtScore: null }],
    ["depth", { liquidityUsd: null }],
  ];

  for (const [what, over] of unknowns) {
    it(`unknown ${what} means careful, not OK`, () => {
      expect(verdict(clean(over)).verdict).toBe("careful");
    });
  }

  it("a token CoinGecko knows nothing about is never green", () => {
    const blank = clean({
      mintAuthority: "unknown",
      freezeAuthority: "unknown",
      honeypot: "unknown",
      gtScore: null,
      holdersCount: null,
      top10Pct: null,
      liquidityUsd: null,
      oldestPoolDays: null,
      sellSharePct: null,
      poolCount: 1,
    });
    expect(verdict(blank).verdict).toBe("careful");
  });
});

describe("red beats amber", () => {
  it("a token that is both unsellable and thinly held can't be used", () => {
    expect(verdict(clean({ honeypot: "yes", mintAuthority: "yes", top10Pct: 90 })).verdict).toBe("cant-use");
  });
});

describe("the lines people read", () => {
  it("puts what decided the verdict first", () => {
    const v = verdict(clean({ liquidityUsd: 30_000 }));
    expect(v.lines[0]!.id).toBe("liquidity");
    expect(v.lines[0]!.ok).toBe(false);
  });

  it("shows depth in ringgit when there is a rate, and US dollars when there isn't", () => {
    expect(line(clean({ liquidityUsd: 1_000_000 }), "liquidity")!.text).toContain("US$1,000,000");
    const rm = verdict(clean({ liquidityUsd: 1_000_000 }), 4.19).lines.find((l) => l.id === "liquidity")!;
    expect(rm.text).toContain("RM");
  });

  it("is deterministic: the same check gives the same answer", () => {
    const c = clean({ gtScore: 12, top10Pct: 77 });
    expect(JSON.stringify(verdict(c))).toBe(JSON.stringify(verdict(c)));
  });
});

describe("the stablecoin exception covers how a fiat-backed coin works", () => {
  // A coin backed by dollars in a bank must be minted when someone pays in
  // and burned when they cash out, and its issuer is regulated into being
  // able to freeze it. Flagging either is noise - and USDC is what this app
  // settles in, so a "Careful" on it teaches people to ignore the chip on
  // the tokens where it counts.
  const stable = (over: Partial<TokenCheck> = {}) =>
    clean({ isStablecoin: true, mintAuthority: "yes", freezeAuthority: "yes", honeypot: "unknown", ...over });

  it("USDC as CoinGecko actually reports it comes out looking OK", () => {
    expect(verdict(stable()).verdict).toBe("looks-ok");
  });

  it("says plainly what the issuer can do, rather than hiding it", () => {
    const text = verdict(stable()).lines.map((l) => l.text).join(" | ");
    expect(text).toContain("The issuer creates and destroys this coin");
    expect(text).toContain("as with all regulated stablecoins");
  });

  it("none of this extends to a token that is not on the allowlist", () => {
    expect(verdict(stable({ isStablecoin: false })).verdict).toBe("cant-use");
  });

  it("a stablecoin still fails on the things that are not about its issuer", () => {
    expect(verdict(stable({ liquidityUsd: 1_000 })).verdict).toBe("cant-use");
    expect(verdict(stable({ honeypot: "yes" })).verdict).toBe("cant-use");
    expect(verdict(stable({ top10Pct: 90 })).verdict).toBe("careful");
  });
});
