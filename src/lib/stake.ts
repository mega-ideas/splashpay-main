// Stake SOL as JupSOL (spec 5.5a, D50). Pure money maths and parsers, shared
// by the server (src/server/stake.ts), the screens and the unit tests.
// Integers only: lamports (1e-9 SOL), JupSOL base units (also 9 decimals),
// sen, and prices in 1e8 fixed point. Never floats.

import { getAddressDecoder } from "@solana/kit";
import { RATE_SCALE, SEN_PER_RINGGIT, formatUnits } from "@/lib/money";

export const SOL_DECIMALS = 9;
export const LAMPORTS_PER_SOL = 1_000_000_000n;

/** Slippage cap on the Jupiter swap, both ways (0.5%). */
export const STAKE_SLIPPAGE_BPS = 50;
/** SOL kept back for fees and account rent: only the rest can be staked. */
export const SOL_RESERVE_LAMPORTS = 50_000_000n;
/** A quote older than this is re-quoted before the user can approve it. */
export const REQUOTE_MS = 30_000;
/** Warn when the swap gives more than this below the stake pool rate (1%). */
export const POOL_GAP_WARN_BPS = 100;
/** Rent-exempt minimum of a 165-byte token account (the JupSOL account, if new). */
export const TOKEN_ACCOUNT_RENT_LAMPORTS = 2_039_280n;
/** Solana's base fee per signature. */
export const BASE_FEE_LAMPORTS = 5_000n;
/** Compute units the stake and unstake transactions ask for. */
export const STAKE_COMPUTE_UNITS = 400_000;

/** DeFiLlama pool "jupiter-staked-sol" on Solana (yields.llama.fi, checked 9 Dec 2026). */
export const STAKE_LLAMA_POOL = "52bd72a7-9e81-4112-abb4-71673e8de9bf";

/** The two labels on every stake screen (spec 5.5a, D54). */
export const STAKE_LABELS = { shariah: "No SC Shariah ruling yet", price: "SOL price can fall" } as const;

export const STAKE_RISK =
  "Staking rewards are variable and aren't guaranteed. SOL price can fall, so the RM value can drop. JupSOL depends on Jupiter's stake pool and swap, and smart contracts can fail. Splashz never holds your money.";

/** A stake pool's SOL backing: total lamports under management and JupSOL in issue. */
export interface PoolRate {
  totalLamports: bigint;
  poolTokenSupply: bigint;
}

function assertPool(pool: PoolRate) {
  if (pool.totalLamports <= 0n || pool.poolTokenSupply <= 0n) throw new RangeError("bad pool rate");
}

function assertAmount(n: bigint) {
  if (typeof n !== "bigint" || n < 0n) throw new RangeError("bad amount");
}

/** SOL (lamports) that `jupsolBase` JupSOL is worth at the pool rate, rounded down. */
export function jupsolToLamports(jupsolBase: bigint, pool: PoolRate): bigint {
  assertAmount(jupsolBase);
  assertPool(pool);
  return (jupsolBase * pool.totalLamports) / pool.poolTokenSupply;
}

/** JupSOL base units that `lamports` SOL buys at the pool rate, rounded down. */
export function lamportsToJupsol(lamports: bigint, pool: PoolRate): bigint {
  assertAmount(lamports);
  assertPool(pool);
  return (lamports * pool.poolTokenSupply) / pool.totalLamports;
}

/** The least a swap of `outBase` delivers with `slippageBps`, rounded down. */
export function minReceived(outBase: bigint, slippageBps: number): bigint {
  assertAmount(outBase);
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > 10_000) throw new RangeError("bad slippage");
  return (outBase * BigInt(10_000 - slippageBps)) / 10_000n;
}

/**
 * How far the swap's output is below what the stake pool rate gives for the
 * same input, in basis points (0 when it's at or above). Stake: SOL in,
 * JupSOL out. Unstake: JupSOL in, SOL out.
 */
export function belowPoolRateBps(kind: "stake" | "unstake", inBase: bigint, outBase: bigint, pool: PoolRate): number {
  assertAmount(inBase);
  assertAmount(outBase);
  const fair = kind === "stake" ? lamportsToJupsol(inBase, pool) : jupsolToLamports(inBase, pool);
  if (fair <= 0n || outBase >= fair) return 0;
  return Number(((fair - outBase) * 10_000n) / fair);
}

/** More than 1% below the pool rate: the sheet warns. */
export function poolRateWarning(gapBps: number | null): boolean {
  return gapBps !== null && gapBps > POOL_GAP_WARN_BPS;
}

/** The most SOL that can be staked: the balance less the 0.05 SOL kept back. */
export function maxStakeLamports(balanceLamports: bigint): bigint {
  assertAmount(balanceLamports);
  return balanceLamports > SOL_RESERVE_LAMPORTS ? balanceLamports - SOL_RESERVE_LAMPORTS : 0n;
}

/** RM value in sen of `lamports` at `solMyr` (RM per SOL, 1e8 fixed point), rounded down. */
export function lamportsToSen(lamports: bigint, solMyr: bigint): bigint {
  assertAmount(lamports);
  assertAmount(solMyr);
  return (lamports * solMyr * SEN_PER_RINGGIT) / (LAMPORTS_PER_SOL * RATE_SCALE);
}

/** The most a one-signature transaction can cost in fees: base fee plus the priority fee, rounded up. */
export function networkFeeBoundLamports(units: number, microLamportsPerUnit: bigint, signatures = 1): bigint {
  if (!Number.isInteger(units) || units < 0 || !Number.isInteger(signatures) || signatures < 1) throw new RangeError("bad fee input");
  assertAmount(microLamportsPerUnit);
  const micro = BigInt(units) * microLamportsPerUnit;
  return BASE_FEE_LAMPORTS * BigInt(signatures) + (micro + 999_999n) / 1_000_000n;
}

export type StakeCheck = { ok: true } | { ok: false; reason: string };

/**
 * After a simulated stake: at least the minimum JupSOL landed in the user's
 * own JupSOL account, and their SOL went down by no more than the amount,
 * the network fee and (if the JupSOL account is new) its rent.
 */
export function checkStakeChange(c: {
  amountLamports: bigint;
  minOutBase: bigint;
  jupsolBefore: bigint;
  jupsolAfter: bigint;
  lamportsBefore: bigint;
  lamportsAfter: bigint;
  feeBound: bigint;
  createsJupsolAccount: boolean;
}): StakeCheck {
  if (c.jupsolAfter - c.jupsolBefore < c.minOutBase) return { ok: false, reason: "The test run didn't deliver the JupSOL Jupiter quoted. Nothing was sent." };
  const spent = c.lamportsBefore - c.lamportsAfter;
  const cap = c.amountLamports + c.feeBound + (c.createsJupsolAccount ? TOKEN_ACCOUNT_RENT_LAMPORTS : 0n);
  if (spent > cap) return { ok: false, reason: "The test run took more SOL than shown. Nothing was sent." };
  return { ok: true };
}

/**
 * After a simulated unstake: exactly the amount of JupSOL left the user's
 * account, and at least the minimum SOL (less the network fee) came back to
 * the user's own wallet.
 */
export function checkUnstakeChange(c: {
  amountBase: bigint;
  minOutLamports: bigint;
  jupsolBefore: bigint;
  jupsolAfter: bigint;
  lamportsBefore: bigint;
  lamportsAfter: bigint;
  feeBound: bigint;
}): StakeCheck {
  if (c.jupsolBefore - c.jupsolAfter !== c.amountBase) return { ok: false, reason: "The test run moved a different amount of JupSOL than shown. Nothing was sent." };
  if (c.lamportsAfter - c.lamportsBefore + c.feeBound < c.minOutLamports) return { ok: false, reason: "The test run didn't return the SOL Jupiter quoted to your wallet. Nothing was sent." };
  return { ok: true };
}

/** The fields Splashz reads from an SPL stake pool account. */
export interface ParsedStakePool extends PoolRate {
  poolMint: string;
  tokenProgram: string;
  lastUpdateEpoch: bigint;
}

const u64 = (d: Uint8Array, o: number) => new DataView(d.buffer, d.byteOffset + o, 8).getBigUint64(0, true);

/**
 * An SPL stake pool account (spl-stake-pool `StakePool`, borsh): account type
 * 1 at byte 0, pool_mint at 162, token_program_id at 226, total_lamports at
 * 258, pool_token_supply at 266, last_update_epoch at 274. Null for anything
 * that isn't a stake pool.
 */
export function parseStakePool(data: Uint8Array): ParsedStakePool | null {
  if (data.length < 282 || data[0] !== 1) return null;
  const dec = getAddressDecoder();
  const totalLamports = u64(data, 258);
  const poolTokenSupply = u64(data, 266);
  if (totalLamports === 0n || poolTokenSupply === 0n) return null;
  return {
    poolMint: dec.decode(data.subarray(162, 194)),
    tokenProgram: dec.decode(data.subarray(226, 258)),
    totalLamports,
    poolTokenSupply,
    lastUpdateEpoch: u64(data, 274),
  };
}

/** "1.2237" SOL for one JupSOL at the pool rate. */
export function solPerJupsolText(pool: PoolRate, frac = 4): string {
  return formatUnits(jupsolToLamports(LAMPORTS_PER_SOL, pool), SOL_DECIMALS, frac);
}

/**
 * SOL or JupSOL base units for display: 4 decimals by default, rounded down,
 * so a balance or an "at least" amount never reads higher than it is.
 */
export function sol(base: bigint | string, frac = 4): string {
  const v = BigInt(base);
  const cut = frac < SOL_DECIMALS ? 10n ** BigInt(SOL_DECIMALS - frac) : 1n;
  const down = v >= 0n ? (v / cut) * cut : -((-v / cut) * cut);
  return formatUnits(down, SOL_DECIMALS, frac);
}

/** GET /api/stake. Amounts are decimal strings of integers. */
export interface StakeResponse {
  /** True on mainnet with the flag on: the buttons work. */
  available: boolean;
  reason: string | null;
  mint: string;
  /** The stake pool rate, read from the pool account; null if it couldn't be read. */
  pool: { totalLamports: string; poolTokenSupply: string; epoch: string; currentEpoch: string | null; stale: boolean } | null;
  /** DeFiLlama's JupSOL staking yield (display only). */
  apy: { avg30dBps: number | null; latestBps: number | null; asOf: string | null };
  /** RM per SOL, 1e8 fixed point (CoinGecko), or null. */
  solMyr: string | null;
  priceAsOf: string | null;
  /** The signed-in wallet's SOL and JupSOL (mainnet with ?owner=). */
  wallet: { lamports: string; jupsolBase: string } | null;
  reserveLamports: string;
  slippageBps: number;
  asOf: string;
}

/** POST /api/stake/build. */
export interface BuiltStake {
  wire: string;
  simulation: { ok: boolean; error: string | null };
  kind: "stake" | "unstake";
  inBase: string;
  outBase: string;
  minOutBase: string;
  route: string;
  slippageBps: number;
  /** Below the stake pool rate, bps; null when the pool couldn't be read. */
  poolGapBps: number | null;
  /** When the server took Jupiter's quote. */
  quotedAt: string;
}
