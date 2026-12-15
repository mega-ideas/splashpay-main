import { afterEach, describe, expect, it, vi } from "vitest";
import { getAddressEncoder, address } from "@solana/kit";
import {
  BASE_FEE_LAMPORTS,
  POOL_GAP_WARN_BPS,
  SOL_RESERVE_LAMPORTS,
  TOKEN_ACCOUNT_RENT_LAMPORTS,
  belowPoolRateBps,
  checkStakeChange,
  checkUnstakeChange,
  jupsolToLamports,
  lamportsToJupsol,
  lamportsToSen,
  maxStakeLamports,
  minReceived,
  networkFeeBoundLamports,
  parseStakePool,
  poolRateWarning,
  sol,
  solPerJupsolText,
} from "@/lib/stake";
import { stakeRateShort } from "@/components/grow/stake-flow";
import { JUPSOL, TOKEN_PROGRAM, tokensFor } from "@/lib/solana/tokens";
import { checkQuote } from "@/lib/solana/swap-checks";

// The JupSOL pool as read on mainnet on 9 Dec 2026 (epoch 1109).
const POOL = { totalLamports: 4_739_816_638_213_305n, poolTokenSupply: 3_873_342_583_482_469n };
const ONE = 1_000_000_000n;

describe("JupSOL ↔ lamports at the pool rate (integers, rounded down)", () => {
  it("values 1 JupSOL at the pool's SOL per JupSOL", () => {
    expect(jupsolToLamports(ONE, POOL)).toBe(1_223_701_889n);
    expect(lamportsToJupsol(ONE, POOL)).toBe(817_192_494n);
    expect(solPerJupsolText(POOL)).toBe("1.2237");
  });

  it("never creates value on a round trip", () => {
    for (const x of [1n, 7n, 999_999_999n, ONE, 123_456_789_012n]) {
      expect(lamportsToJupsol(jupsolToLamports(x, POOL), POOL)).toBeLessThanOrEqual(x);
      expect(jupsolToLamports(lamportsToJupsol(x, POOL), POOL)).toBeLessThanOrEqual(x);
    }
  });

  it("zero is zero", () => {
    expect(jupsolToLamports(0n, POOL)).toBe(0n);
    expect(lamportsToJupsol(0n, POOL)).toBe(0n);
  });

  it("refuses floats, negatives and an empty pool", () => {
    expect(() => jupsolToLamports(1.5 as unknown as bigint, POOL)).toThrow();
    expect(() => lamportsToJupsol(-1n, POOL)).toThrow();
    expect(() => jupsolToLamports(ONE, { totalLamports: 0n, poolTokenSupply: 1n })).toThrow();
    expect(() => lamportsToJupsol(ONE, { totalLamports: 1n, poolTokenSupply: 0n })).toThrow();
  });
});

describe("minimum received", () => {
  it("takes 0.5% off and rounds down", () => {
    expect(minReceived(ONE, 50)).toBe(995_000_000n);
    expect(minReceived(1_999n, 50)).toBe(1_989n);
    expect(minReceived(ONE, 0)).toBe(ONE);
  });

  it("refuses bad slippage and float amounts", () => {
    expect(() => minReceived(ONE, -1)).toThrow();
    expect(() => minReceived(ONE, 10_001)).toThrow();
    expect(() => minReceived(ONE, 0.5)).toThrow();
    expect(() => minReceived(1 as unknown as bigint, 50)).toThrow();
  });

  it("matches the threshold Splashz accepts from Jupiter", () => {
    const out = 817_000_000n;
    const want = { inputMint: "So11111111111111111111111111111111111111112", outputMint: JUPSOL.mint, swapMode: "ExactIn" as const, amount: ONE, slippageBps: 50 };
    const q = { inputMint: want.inputMint, outputMint: want.outputMint, inAmount: ONE.toString(), outAmount: out.toString(), otherAmountThreshold: minReceived(out, 50).toString(), swapMode: "ExactIn", slippageBps: 50 };
    expect(checkQuote(q, want)).toBeNull();
    // Wider than the 0.5% cap: refused.
    expect(checkQuote({ ...q, slippageBps: 100, otherAmountThreshold: minReceived(out, 100).toString() }, want)).toMatch(/more slippage/);
  });
});

describe("the 1% warning against the pool rate", () => {
  const fair = jupsolToLamports(ONE, POOL); // 1.223701889 SOL

  it("unstake: warns only when the swap is more than 1% below", () => {
    expect(belowPoolRateBps("unstake", ONE, (fair * 9_890n) / 10_000n, POOL)).toBeGreaterThan(POOL_GAP_WARN_BPS);
    expect(poolRateWarning(belowPoolRateBps("unstake", ONE, (fair * 9_890n) / 10_000n, POOL))).toBe(true);
    // 0.5% below: fine.
    expect(poolRateWarning(belowPoolRateBps("unstake", ONE, (fair * 9_950n) / 10_000n, POOL))).toBe(false);
    // Exactly 1%: not "more than 1%".
    expect(belowPoolRateBps("unstake", ONE, 1_211_464_870n, POOL)).toBe(100);
    expect(poolRateWarning(100)).toBe(false);
    expect(poolRateWarning(101)).toBe(true);
  });

  it("is zero at or above the pool rate", () => {
    expect(belowPoolRateBps("unstake", ONE, fair, POOL)).toBe(0);
    expect(belowPoolRateBps("unstake", ONE, fair + 1_000n, POOL)).toBe(0);
    expect(belowPoolRateBps("stake", ONE, lamportsToJupsol(ONE, POOL), POOL)).toBe(0);
  });

  it("stake: measures JupSOL received against the pool rate", () => {
    const fairJ = lamportsToJupsol(ONE, POOL);
    expect(belowPoolRateBps("stake", ONE, (fairJ * 9_800n) / 10_000n, POOL)).toBe(200);
  });

  it("no pool rate, no warning", () => {
    expect(poolRateWarning(null)).toBe(false);
  });
});

describe("what can be staked", () => {
  it("keeps 0.05 SOL back", () => {
    expect(SOL_RESERVE_LAMPORTS).toBe(50_000_000n);
    expect(maxStakeLamports(ONE)).toBe(950_000_000n);
    expect(maxStakeLamports(50_000_000n)).toBe(0n);
    expect(maxStakeLamports(40_000_000n)).toBe(0n);
    expect(maxStakeLamports(0n)).toBe(0n);
  });
});

describe("RM value", () => {
  it("values lamports at the SOL price in sen, rounded down", () => {
    // RM 650.12345678 per SOL (1e8 fixed point).
    expect(lamportsToSen(ONE, 65_012_345_678n)).toBe(65_012n);
    expect(lamportsToSen(jupsolToLamports(ONE, POOL), 65_012_345_678n)).toBe(79_555n);
    expect(lamportsToSen(0n, 65_012_345_678n)).toBe(0n);
  });
});

describe("network fee bound", () => {
  it("base fee plus the priority fee, rounded up", () => {
    expect(networkFeeBoundLamports(400_000, 20_000n)).toBe(BASE_FEE_LAMPORTS + 8_000n);
    expect(networkFeeBoundLamports(400_000, 1n)).toBe(BASE_FEE_LAMPORTS + 1n);
    expect(networkFeeBoundLamports(400_000, 0n)).toBe(BASE_FEE_LAMPORTS);
    expect(() => networkFeeBoundLamports(1.5, 1n)).toThrow();
  });
});

describe("simulation checks", () => {
  const fee = 13_000n;
  const stake = {
    amountLamports: 500_000_000n,
    minOutBase: 406_000_000n,
    jupsolBefore: 0n,
    jupsolAfter: 408_000_000n,
    lamportsBefore: ONE,
    lamportsAfter: ONE - 500_000_000n - fee - TOKEN_ACCOUNT_RENT_LAMPORTS,
    feeBound: fee,
    createsJupsolAccount: true,
  };

  it("stake passes when the minimum lands and SOL moves by the amount, fee and new account rent", () => {
    expect(checkStakeChange(stake)).toEqual({ ok: true });
  });
  it("stake fails when less than the minimum JupSOL lands", () => {
    expect(checkStakeChange({ ...stake, jupsolAfter: 405_999_999n }).ok).toBe(false);
  });
  it("stake fails when more SOL leaves than shown", () => {
    expect(checkStakeChange({ ...stake, lamportsAfter: stake.lamportsAfter - 1n }).ok).toBe(false);
    // No new JupSOL account: no rent allowance.
    expect(checkStakeChange({ ...stake, createsJupsolAccount: false }).ok).toBe(false);
  });

  const unstake = {
    amountBase: 400_000_000n,
    minOutLamports: 487_000_000n,
    jupsolBefore: 400_000_000n,
    jupsolAfter: 0n,
    lamportsBefore: 60_000_000n,
    lamportsAfter: 60_000_000n + 489_000_000n - fee,
    feeBound: fee,
  };

  it("unstake passes when exactly the JupSOL leaves and at least the minimum SOL arrives", () => {
    expect(checkUnstakeChange(unstake)).toEqual({ ok: true });
  });
  it("unstake fails when a different JupSOL amount moves", () => {
    expect(checkUnstakeChange({ ...unstake, jupsolAfter: 1n }).ok).toBe(false);
  });
  it("unstake fails when the SOL doesn't come back to the wallet", () => {
    expect(checkUnstakeChange({ ...unstake, lamportsAfter: unstake.lamportsBefore - fee }).ok).toBe(false);
  });
});

/** A 611-byte SPL stake pool account with the fields Splashz reads. */
function poolAccount(o: { type?: number; mint?: string; program?: string; total?: bigint; supply?: bigint; epoch?: bigint } = {}): Uint8Array {
  const d = new Uint8Array(611);
  const enc = getAddressEncoder();
  d[0] = o.type ?? 1;
  d.set(enc.encode(address(o.mint ?? JUPSOL.mint)), 162);
  d.set(enc.encode(address(o.program ?? TOKEN_PROGRAM)), 226);
  const v = new DataView(d.buffer);
  v.setBigUint64(258, o.total ?? POOL.totalLamports, true);
  v.setBigUint64(266, o.supply ?? POOL.poolTokenSupply, true);
  v.setBigUint64(274, o.epoch ?? 1109n, true);
  return d;
}

describe("stake pool account parser", () => {
  it("reads the mint, token program, totals and epoch", () => {
    expect(parseStakePool(poolAccount())).toEqual({
      poolMint: JUPSOL.mint,
      tokenProgram: TOKEN_PROGRAM,
      totalLamports: POOL.totalLamports,
      poolTokenSupply: POOL.poolTokenSupply,
      lastUpdateEpoch: 1109n,
    });
  });
  it("reads from a slice of a bigger buffer", () => {
    const big = new Uint8Array(700);
    big.set(poolAccount(), 40);
    expect(parseStakePool(big.subarray(40, 651))?.totalLamports).toBe(POOL.totalLamports);
  });
  it("refuses anything that isn't an initialised stake pool", () => {
    expect(parseStakePool(poolAccount({ type: 2 }))).toBeNull();
    expect(parseStakePool(new Uint8Array(100))).toBeNull();
    expect(parseStakePool(poolAccount({ supply: 0n }))).toBeNull();
    expect(parseStakePool(poolAccount({ total: 0n }))).toBeNull();
  });
});

describe("JupSOL token entry", () => {
  it("is the verified mainnet mint and stays off the payment allowlist", () => {
    expect(JUPSOL.mint).toBe("jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v");
    expect(JUPSOL.decimals).toBe(9);
    expect(JUPSOL.tokenProgram).toBe(TOKEN_PROGRAM);
    expect(tokensFor("mainnet-beta").some((t) => t.mint === JUPSOL.mint)).toBe(false);
    expect(tokensFor("devnet").some((t) => t.mint === JUPSOL.mint)).toBe(false);
  });
});

describe("display", () => {
  it("shows SOL and JupSOL with 4 decimals, rounded down", () => {
    expect(sol(1_223_701_889n)).toBe("1.2237");
    expect(sol("950000000")).toBe("0.9500");
    // 0.48948 SOL must not read as 0.4895: a balance or a minimum never rounds up.
    expect(sol(489_480_000n)).toBe("0.4894");
    expect(sol(999_990_000n)).toBe("0.9999");
  });
});

describe("Stake SOL flag", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });
  it("is on by default (empty or unset)", async () => {
    vi.stubEnv("NEXT_PUBLIC_STAKE_SOL_ENABLED", "");
    vi.resetModules();
    const { publicConfig } = await import("@/lib/config");
    expect(publicConfig.stakeSol).toBe(true);
  });
  it("is off only when set to \"false\"", async () => {
    vi.stubEnv("NEXT_PUBLIC_STAKE_SOL_ENABLED", "false");
    vi.resetModules();
    const { publicConfig } = await import("@/lib/config");
    expect(publicConfig.stakeSol).toBe(false);
  });
});

describe("the rate on the Earn tile says itself once", () => {
  // The tile read "5.19% a year, variable a year, variable": grow.tsx added
  // the qualifier that stakeRateShort already ends with. Every rate in the
  // app has to say "variable" (CLAUDE.md), which is exactly why the words
  // are easy to add a second time without noticing.
  const withRate = (avg: number | null, latest: number | null) =>
    ({ apy: { avg30dBps: avg, latestBps: latest } }) as Parameters<typeof stakeRateShort>[0];

  it("ends with one qualifier, not two", async () => {
    const text = stakeRateShort(withRate(519, null));
    expect(text).toBe("5.19% a year, variable");
    expect(text!.match(/a year, variable/g)).toHaveLength(1);
  });

  it("falls back to the 24-hour rate when there is no 30-day average", () => {
    expect(stakeRateShort(withRate(null, 475))).toBe("4.75% a year, variable");
  });

  it("says nothing rather than a rate it does not have", () => {
    // No figure means nothing to qualify, so the tile names the thing instead.
    expect(stakeRateShort(withRate(null, null))).toBeNull();
    expect(stakeRateShort(null)).toBeNull();
  });
});
