import { afterEach, describe, expect, it, vi } from "vitest";

// checkoutQuote with CoinGecko faked: MYRC direct vs USDC swapped, on
// mainnet and devnet. Money stays integers throughout.

const MYRC = "myrcAs6bpP2g5oGHZ3qpgrfZQAFkbo9KUHdqYDXMjGv";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

async function load(cluster: "mainnet-beta" | "devnet", opts: { myrcPegBps?: number | null; liquidityUsd?: bigint | null; fxAgeMs?: number } = {}) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SOLANA_CLUSTER", cluster);
  const liquidity = vi.fn(async () => ({ usd: opts.liquidityUsd === undefined ? 2_000_000n : opts.liquidityUsd, asOf: new Date(), stale: false }));
  vi.doMock("@/server/coingecko", () => ({
    getFx: async () => ({
      myrPerUsdc: 414_000_000n,
      myrPerUsdt: 413_500_000n,
      usdcPegBps: 1,
      usdtPegBps: 2,
      asOf: new Date(Date.now() - (opts.fxAgeMs ?? 0)),
      stale: false,
    }),
    getSolanaTokenMyr: async () => ({ myr: 100_000_000n, pegBps: opts.myrcPegBps === undefined ? 10 : opts.myrcPegBps, asOf: new Date(), stale: false }),
    getSolanaTokenLiquidityUsd: liquidity,
  }));
  const mod = await import("@/server/quote");
  return { ...mod, liquidity };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.doUnmock("@/server/coingecko");
});

describe("checkoutQuote: MYRC direct (mainnet)", () => {
  it("pays the bill at par with no swap and no liquidity lookup", async () => {
    const { checkoutQuote, liquidity } = await load("mainnet-beta");
    const q = await checkoutQuote(1850, "MYRC");
    expect(q.ok).toBe(true);
    expect(q.swap).toBe(false);
    expect(q.pay.token.mint).toBe(MYRC);
    expect(q.settle.token.mint).toBe(MYRC);
    expect(q.pay.estimateBase).toBe("18500000");
    expect(q.settle.amountBase).toBe("18500000");
    expect(q.payRateMicro).toBe("1000000");
    expect(liquidity).not.toHaveBeenCalled();
    expect(q.checks.map((c) => c.detail)).toEqual(["Shop price matches: RM 18.50 = 18.50 MYRC", "0.10% from RM 1", "No swap needed"]);
  });
  it("still refuses a de-pegged MYRC", async () => {
    const { checkoutQuote } = await load("mainnet-beta", { myrcPegBps: 250 });
    const q = await checkoutQuote(1850, "MYRC");
    expect(q.ok).toBe(false);
    expect(q.reason).toBe("MYRC peg: 2.50% from RM 1");
  });
  it("refuses MYRC with a stale price", async () => {
    const { checkoutQuote } = await load("mainnet-beta", { fxAgeMs: 10 * 60_000 });
    expect((await checkoutQuote(1850, "MYRC")).ok).toBe(false);
  });
});

describe("checkoutQuote: USDC swapped to MYRC (mainnet)", () => {
  it("rounds the USDC up so the café is never short, and checks liquidity", async () => {
    const { checkoutQuote } = await load("mainnet-beta");
    const q = await checkoutQuote(1850, "USDC");
    expect(q.ok).toBe(true);
    expect(q.swap).toBe(true);
    expect(q.pay.token.mint).toBe(USDC);
    // 18.50 / 4.14 = 4.4685990… -> 4.468600 USDC (rounded up).
    expect(q.pay.estimateBase).toBe("4468600");
    expect(q.settle.amountBase).toBe("18500000");
    expect(q.payRateMicro).toBe("4140000");
    expect(q.checks.find((c) => c.label === "Price")?.detail).toBe("Rate: 1 USDC = RM 4.14");
    expect(q.checks.filter((c) => c.group === "liquidity").map((c) => c.label)).toEqual(["Liquidity", "Order size"]);
  });
  it("blocks when MYRC pools are too thin", async () => {
    const { checkoutQuote } = await load("mainnet-beta", { liquidityUsd: 10n });
    const q = await checkoutQuote(1850, "USDC");
    expect(q.ok).toBe(false);
    expect(q.reason).toMatch(/^Liquidity:/);
  });
});

describe("checkoutQuote: devnet", () => {
  it("pays devnet USDC straight in and has no MYRC", async () => {
    const { checkoutQuote, PayTokenUnavailableError } = await load("devnet");
    const q = await checkoutQuote(1250, "USDC");
    expect(q.swap).toBe(false);
    expect(q.pay.estimateBase).toBe(q.settle.amountBase);
    expect(q.checks.at(-1)?.detail).toBe("No swap needed");
    await expect(checkoutQuote(1250, "MYRC")).rejects.toBeInstanceOf(PayTokenUnavailableError);
  });
});
