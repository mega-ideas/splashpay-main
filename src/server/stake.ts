import "server-only";
import { address, createNoopSigner, getAddressEncoder, type Address, type Instruction } from "@solana/kit";
import { getSetComputeUnitLimitInstruction } from "@solana-program/compute-budget";
import { getTransferSolInstruction } from "@solana-program/system";
import { getCloseAccountInstruction, getCreateAssociatedTokenIdempotentInstruction, getSyncNativeInstruction } from "@solana-program/token";
import { withRpc } from "@/server/solana";
import { ApiError } from "@/server/errors";
import { cgFetch } from "@/server/coingecko";
import { quoteExactIn, swapInstructions } from "@/server/jupiter";
import { getPoolYield } from "@/server/yields";
import { TxTooLargeError, buildSimulateWatching, priorityFeeMicroLamports, tokenAccountAmount } from "@/server/tx";
import { associatedTokenAddress } from "@/lib/solana/splash-pay";
import { tokenAccountAuthorities } from "@/lib/solana/swap-checks";
import { JUPSOL, TOKEN_PROGRAM, WSOL_MINT } from "@/lib/solana/tokens";
import { publicConfig } from "@/lib/config";
import { priceToFixed } from "@/lib/money";
import {
  SOL_RESERVE_LAMPORTS,
  STAKE_COMPUTE_UNITS,
  STAKE_LLAMA_POOL,
  STAKE_SLIPPAGE_BPS,
  belowPoolRateBps,
  checkStakeChange,
  checkUnstakeChange,
  maxStakeLamports,
  networkFeeBoundLamports,
  parseStakePool,
  type BuiltStake,
  type ParsedStakePool,
  type StakeResponse,
} from "@/lib/stake";

// Stake SOL as JupSOL (spec 5.5a, D50). Not a deposit anywhere: SOL is
// swapped for JupSOL with Jupiter, in the user's own wallet, and Unstake swaps
// it back. Splashz holds nothing. The server builds and simulates; the user
// signs in their own wallet.
//
// Native SOL is wrapped and unwrapped by our own instructions around
// Jupiter's swap, in the user's own wrapped-SOL account, which is closed back
// to the user at the end. The user pays this transaction's fee and rent from
// their own SOL (they are staking SOL, so they hold some): it is signed with
// sponsorship off, so no sponsored rent can be refunded by the close.

const COMPUTE_BUDGET = "ComputeBudget111111111111111111111111111111";
const SOL_PRICE_PATH = "/simple/price?ids=solana&vs_currencies=myr&include_last_updated_at=true&precision=full";

function unavailableReason(): string | null {
  if (!publicConfig.stakeSol) return "Stake SOL is coming soon.";
  if (publicConfig.cluster !== "mainnet-beta") return "Stake SOL runs on mainnet only. Jupiter has no devnet.";
  return null;
}

/** The JupSOL stake pool, read from its own account on Solana. Throws if it isn't the pool we expect. */
export async function readStakePool(): Promise<ParsedStakePool & { currentEpoch: bigint | null }> {
  const [acct, epoch] = await Promise.all([
    withRpc((rpc) => rpc.getAccountInfo(address(JUPSOL.stakePool), { encoding: "base64", commitment: "confirmed" }).send()),
    withRpc((rpc) => rpc.getEpochInfo({ commitment: "confirmed" }).send()).catch(() => null),
  ]);
  const v = acct.value;
  if (!v || v.owner !== JUPSOL.stakePoolProgram) throw new Error("stake pool account missing or not owned by the stake pool program");
  const pool = parseStakePool(Buffer.from(v.data[0], "base64"));
  if (!pool || pool.poolMint !== JUPSOL.mint || pool.tokenProgram !== TOKEN_PROGRAM) throw new Error("stake pool account isn't JupSOL's");
  return { ...pool, currentEpoch: epoch ? BigInt(epoch.epoch) : null };
}

/** RM per SOL from CoinGecko, 1e8 fixed point. */
async function solMyr(): Promise<{ myr: bigint; asOf: Date } | null> {
  const r = await cgFetch<Record<string, { myr?: number; last_updated_at?: number }>>(SOL_PRICE_PATH);
  const row = r.value.solana;
  if (!row?.myr) return null;
  const updated = row.last_updated_at ? new Date(row.last_updated_at * 1000) : r.asOf;
  return { myr: priceToFixed(row.myr), asOf: updated < r.asOf ? updated : r.asOf };
}

async function walletHoldings(owner: Address, jupsolAta: Address): Promise<{ lamports: bigint; jupsolBase: bigint; jupsolAccountExists: boolean }> {
  const res = await withRpc((rpc) => rpc.getMultipleAccounts([jupsolAta, owner], { encoding: "base64", commitment: "confirmed" }).send());
  const ata = res.value[0];
  return {
    jupsolBase: tokenAccountAmount(ata ? ata.data[0] : null) ?? 0n,
    jupsolAccountExists: Boolean(ata),
    lamports: res.value[1] ? BigInt(res.value[1].lamports) : 0n,
  };
}

/** The Stake SOL screen: rate, pool rate, SOL price, and (mainnet, ?owner=) the wallet's SOL and JupSOL. */
export async function getStake(owner: string | null): Promise<StakeResponse> {
  const reason = unavailableReason();
  const mainnet = publicConfig.cluster === "mainnet-beta";
  const [pool, apy, price] = await Promise.all([
    mainnet ? readStakePool().catch(() => null) : Promise.resolve(null),
    getPoolYield(STAKE_LLAMA_POOL),
    solMyr().catch(() => null),
  ]);
  let wallet: StakeResponse["wallet"] = null;
  if (!reason && owner) {
    const o = address(owner);
    const h = await walletHoldings(o, await associatedTokenAddress(o, address(JUPSOL.mint), address(TOKEN_PROGRAM)));
    wallet = { lamports: h.lamports.toString(), jupsolBase: h.jupsolBase.toString() };
  }
  return {
    available: reason === null,
    reason,
    mint: JUPSOL.mint,
    pool: pool
      ? {
          totalLamports: pool.totalLamports.toString(),
          poolTokenSupply: pool.poolTokenSupply.toString(),
          epoch: pool.lastUpdateEpoch.toString(),
          currentEpoch: pool.currentEpoch?.toString() ?? null,
          stale: pool.currentEpoch !== null && pool.lastUpdateEpoch < pool.currentEpoch,
        }
      : null,
    apy: { avg30dBps: apy?.value.apy30dBps ?? null, latestBps: apy?.value.apyBps ?? null, asOf: apy?.value.asOf ?? null },
    solMyr: price?.myr.toString() ?? null,
    priceAsOf: price?.asOf.toISOString() ?? null,
    wallet,
    reserveLamports: SOL_RESERVE_LAMPORTS.toString(),
    slippageBps: STAKE_SLIPPAGE_BPS,
    asOf: new Date().toISOString(),
  };
}

/** A 32-byte key from an account equals this address. */
const sameKey = (raw: Uint8Array, a: string) => Buffer.from(raw).equals(Buffer.from(getAddressEncoder().encode(address(a))));

/**
 * Build and simulate a stake (SOL → JupSOL) or unstake (JupSOL → SOL) for
 * `owner`. Both land in the owner's own accounts; the simulation proves it
 * before the sheet offers the button.
 */
export async function buildStake(input: { kind: "stake" | "unstake"; owner: string; amountBase: bigint | "max" }): Promise<BuiltStake> {
  const reason = unavailableReason();
  if (reason) throw new ApiError(409, reason);
  const owner = address(input.owner);
  const jupsolMint = address(JUPSOL.mint);
  const wsolMint = address(WSOL_MINT);
  const tokenProgram = address(TOKEN_PROGRAM);
  const [jupsolAta, wsolAta] = await Promise.all([associatedTokenAddress(owner, jupsolMint, tokenProgram), associatedTokenAddress(owner, wsolMint, tokenProgram)]);
  const held = await walletHoldings(owner, jupsolAta);

  let amount: bigint;
  if (input.kind === "stake") {
    const max = maxStakeLamports(held.lamports);
    amount = input.amountBase === "max" ? max : input.amountBase;
    if (amount <= 0n) throw new ApiError(400, max === 0n ? "Splashz keeps 0.05 SOL in your wallet for fees, so there's no SOL to stake yet." : "Enter an amount.");
    if (amount > max) throw new ApiError(400, "That's more than you can stake. Splashz keeps 0.05 SOL in your wallet for fees.");
  } else {
    amount = input.amountBase === "max" ? held.jupsolBase : input.amountBase;
    if (amount <= 0n) throw new ApiError(400, held.jupsolBase === 0n ? "You don't have any JupSOL to unstake." : "Enter an amount.");
    if (amount > held.jupsolBase) throw new ApiError(400, "That's more JupSOL than you have.");
  }

  const pool = await readStakePool().catch(() => null);
  const [inputMint, outputMint] = input.kind === "stake" ? [WSOL_MINT, JUPSOL.mint] : [JUPSOL.mint, WSOL_MINT];
  const quote = await quoteExactIn({ inputMint, outputMint, inAmount: amount, slippageBps: STAKE_SLIPPAGE_BPS });
  const quotedAt = new Date().toISOString();
  const outBase = BigInt(quote.outAmount);
  const minOut = BigInt(quote.otherAmountThreshold);
  // Checked in swapInstructions: only Jupiter, ATA creation and SyncNative, and nobody signs but the owner.
  const swap = await swapInstructions(quote, input.owner);

  const signer = createNoopSigner(owner);
  const ixs: Instruction[] = [
    getSetComputeUnitLimitInstruction({ units: STAKE_COMPUTE_UNITS }),
    // The owner's own wrapped-SOL account (rent from the owner, returned by the close below).
    getCreateAssociatedTokenIdempotentInstruction({ payer: signer, ata: wsolAta, owner, mint: wsolMint, tokenProgram }),
  ];
  if (input.kind === "stake") {
    ixs.push(getTransferSolInstruction({ source: signer, destination: wsolAta, amount }), getSyncNativeInstruction({ account: wsolAta }));
  }
  // Our own compute budget only, so the fee bound below is exact.
  ixs.push(...swap.instructions.filter((ix) => ix.programAddress !== COMPUTE_BUDGET));
  // Unwrap: the wrapped-SOL account closes to the owner, never anyone else.
  ixs.push(getCloseAccountInstruction({ account: wsolAta, destination: owner, owner: signer }));

  let built;
  try {
    built = await buildSimulateWatching({ payer: owner, instructions: ixs, lookupTables: swap.lookupTables, selfFunded: true }, [jupsolAta, owner]);
  } catch (e) {
    if (e instanceof TxTooLargeError) throw new ApiError(503, "Jupiter's route doesn't fit in one transaction right now. Try again in a minute.");
    throw e;
  }
  let simulation = built.built.simulation;
  if (simulation.ok) {
    const feeBound = networkFeeBoundLamports(STAKE_COMPUTE_UNITS, priorityFeeMicroLamports());
    const jupsolAfter = tokenAccountAmount(built.accounts[0] ?? null) ?? 0n;
    const lamportsAfter = built.lamports[1] ?? 0n;
    const check =
      input.kind === "stake"
        ? checkStakeChange({
            amountLamports: amount,
            minOutBase: minOut,
            jupsolBefore: held.jupsolBase,
            jupsolAfter,
            lamportsBefore: held.lamports,
            lamportsAfter,
            feeBound,
            createsJupsolAccount: !held.jupsolAccountExists,
          })
        : checkUnstakeChange({
            amountBase: amount,
            minOutLamports: minOut,
            jupsolBefore: held.jupsolBase,
            jupsolAfter,
            lamportsBefore: held.lamports,
            lamportsAfter,
            feeBound,
          });
    if (!check.ok) simulation = { ...simulation, ok: false, error: check.reason };
    // The JupSOL account must still be the owner's alone: no new owner, no delegate.
    const auth = built.accounts[0] ? tokenAccountAuthorities(Buffer.from(built.accounts[0], "base64")) : null;
    if (simulation.ok && built.accounts[0] && (!auth || !sameKey(auth.owner, input.owner) || auth.hasDelegate)) {
      simulation = { ...simulation, ok: false, error: "The swap would change who controls your JupSOL. Nothing was sent." };
    }
  }

  return {
    wire: built.built.wire,
    simulation: { ok: simulation.ok, error: simulation.error },
    kind: input.kind,
    inBase: amount.toString(),
    outBase: outBase.toString(),
    minOutBase: minOut.toString(),
    route: swap.routeLabel,
    slippageBps: STAKE_SLIPPAGE_BPS,
    poolGapBps: pool ? belowPoolRateBps(input.kind, amount, outBase, pool) : null,
    quotedAt,
  };
}
