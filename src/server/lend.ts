import "server-only";
import { assertSpendable } from "@/server/deposits";
import { address, getAddressDecoder, getCompiledTransactionMessageDecoder, getTransactionDecoder, type Base64EncodedWireTransaction } from "@solana/kit";
import { serverEnv } from "@/server/env";
import { withRpc } from "@/server/solana";
import { ApiError } from "@/server/errors";
import { getFx } from "@/server/coingecko";
import { keepHoldForDay, releaseHold, reserveDailyCap, SEND_HOLD_MS, valueSen } from "@/server/spend";
import { simulateWireAs, tokenAccountAmount, type Simulation } from "@/server/tx";
import { checkLendInstructions, tokenAccountAuthorities } from "@/lib/solana/swap-checks";
import { associatedTokenAddress } from "@/lib/solana/splash-pay";
import { publicConfig } from "@/lib/config";
import { tokenBySymbol } from "@/lib/solana/tokens";
import { checkEarnBalanceChange, mean30dBps } from "@/lib/earn";

// Earn (spec 5.5): Jupiter Lend USDC. Jupiter returns an unsigned
// transaction; before the user sees it we check who pays and signs, which
// programs it calls, and (by simulating it) that the user's USDC moves by
// exactly the amount on the sheet. Mainnet only: Jupiter Lend has no devnet.

const KEY = () => serverEnv().JUPITER_API_KEY;
const BASE = () => process.env.JUPITER_LEND_API_BASE || (KEY() ? "https://api.jup.ag/lend/v1" : "https://lite-api.jup.ag/lend/v1");

/** Programs a Jupiter Lend Earn transaction may call (checked 5 Dec 2026). */
export const LEND_PROGRAMS = new Set([
  "jup3YeL8QhtSx1e253b2FDvsMNC87fDrgQZivbrndc9", // Jupiter Lend (lending)
  "ComputeBudget111111111111111111111111111111",
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "11111111111111111111111111111111",
]);

/** DeFiLlama pool for Jupiter Lend USDC on Solana (yields.llama.fi). */
const LLAMA_POOL = "d783c8df-e2ed-44b4-8317-161ccc1b5f06";

export class EarnUnavailableError extends ApiError {
  constructor(message = "Jupiter Lend isn't answering right now. Try again in a minute.") {
    super(503, message);
  }
}

async function lendFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const key = KEY();
  let res: Response;
  try {
    res = await fetch(`${BASE()}${path}`, {
      ...init,
      headers: { "content-type": "application/json", ...(key ? { "x-api-key": key } : {}) },
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
    });
  } catch {
    throw new EarnUnavailableError();
  }
  if (!res.ok) throw new EarnUnavailableError();
  return (await res.json()) as T;
}

interface LendToken {
  address: string;
  symbol: string;
  decimals: number;
  assetAddress: string;
  totalAssets: string;
  supplyRate: string;
  rewardsRate: string;
  totalRate: string;
  liquiditySupplyData?: { withdrawable?: string };
}

interface LendPosition {
  token: LendToken;
  ownerAddress: string;
  shares: string;
  underlyingAssets: string;
}

export interface EarnVault {
  jlMint: string;
  /** Current rate in basis points a year (supply + rewards), from Jupiter. */
  rateBps: number;
  supplyBps: number;
  rewardsBps: number;
  totalAssetsBase: string;
  withdrawableBase: string | null;
}

let tokenCache: { at: number; value: EarnVault } | null = null;

/** Jupiter Lend is mainnet only, so the vault is always mainnet USDC. */
function usdc() {
  const t = tokenBySymbol("mainnet-beta", "USDC");
  if (!t) throw new Error("no USDC");
  return t;
}

export async function earnVault(): Promise<EarnVault> {
  if (tokenCache && Date.now() - tokenCache.at < 60_000) return tokenCache.value;
  const list = await lendFetch<LendToken[]>("/earn/tokens");
  const t = list.find((x) => x.assetAddress === usdc().mint);
  if (!t) throw new EarnUnavailableError("Jupiter Lend has no USDC vault right now.");
  const value: EarnVault = {
    jlMint: t.address,
    rateBps: Number(t.totalRate),
    supplyBps: Number(t.supplyRate),
    rewardsBps: Number(t.rewardsRate),
    totalAssetsBase: t.totalAssets,
    withdrawableBase: t.liquiditySupplyData?.withdrawable ?? null,
  };
  tokenCache = { at: Date.now(), value };
  return value;
}

export async function earnPosition(owner: string): Promise<{ sharesBase: string; underlyingBase: string }> {
  const list = await lendFetch<LendPosition[]>(`/earn/positions?users=${owner}`);
  const p = list.find((x) => x.token.assetAddress === usdc().mint);
  return { sharesBase: p?.shares ?? "0", underlyingBase: p?.underlyingAssets ?? "0" };
}

export async function earnEarnings(owner: string, jlMint: string): Promise<string | null> {
  try {
    const list = await lendFetch<Array<{ address: string; earnings: number | string }>>(`/earn/earnings?user=${owner}&positions=${jlMint}`);
    const e = list.find((x) => x.address === jlMint);
    return e ? BigInt(e.earnings).toString() : null;
  } catch {
    return null;
  }
}

let llamaCache: { at: number; value: number | null } | null = null;

/** 30-day average rate from DeFiLlama, in bps. Cached an hour; null if unavailable. */
export async function earnAvg30dBps(): Promise<number | null> {
  if (llamaCache && Date.now() - llamaCache.at < 3600_000) return llamaCache.value;
  let value: number | null = null;
  try {
    const res = await fetch(`https://yields.llama.fi/chart/${LLAMA_POOL}`, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
    if (res.ok) {
      const body = (await res.json()) as { data?: Array<{ timestamp: string; apy: number | null }> };
      value = mean30dBps(body.data ?? []);
    }
  } catch {
    value = null;
  }
  llamaCache = { at: Date.now(), value: value ?? llamaCache?.value ?? null };
  return llamaCache.value;
}

export function assertMainnet() {
  if (publicConfig.cluster !== "mainnet-beta") {
    throw new ApiError(409, "Earn runs on mainnet only. Jupiter Lend has no devnet vaults.");
  }
}

/** Reject anything that isn't a plain Jupiter Lend transaction paid and signed by `owner` alone. */
export function inspectLendTransaction(wireB64: string, owner: string): void {
  let message;
  try {
    const tx = getTransactionDecoder().decode(Buffer.from(wireB64, "base64"));
    message = getCompiledTransactionMessageDecoder().decode(tx.messageBytes);
  } catch {
    throw new EarnUnavailableError("Jupiter Lend sent a transaction we couldn't read.");
  }
  if (message.version !== "legacy" && message.version !== 0) throw new EarnUnavailableError("Jupiter Lend sent a transaction version we don't support.");
  if (message.staticAccounts[0] !== owner) throw new EarnUnavailableError("Jupiter Lend's transaction had the wrong fee payer.");
  if (message.header.numSignerAccounts !== 1) throw new EarnUnavailableError("Jupiter Lend's transaction asked for extra signers.");
  const views = message.instructions.map((ix) => {
    const program = message.staticAccounts[ix.programAddressIndex];
    if (!program || !LEND_PROGRAMS.has(program)) throw new EarnUnavailableError("Jupiter Lend's transaction called a program we don't expect.");
    return {
      program,
      data: ix.data ?? new Uint8Array(),
      // An account from a lookup table has no static address here: it never matches the owner.
      accounts: (ix.accountIndices ?? []).map((i) => ({ address: message.staticAccounts[i] ?? "", signer: i < message.header.numSignerAccounts })),
    };
  });
  const bad = checkLendInstructions(views, owner);
  if (bad) throw new EarnUnavailableError(bad);
}

export interface BuiltEarn {
  wire: string;
  kind: "deposit" | "withdraw";
  amountBase: string;
  simulation: Simulation;
  /** A deposit's hold against today's limit (given back if the sheet closes unsigned). */
  holdId?: string;
}

/** The owner's account for the vault's share token (its program is read from the mint). */
async function shareAccount(owner: string): Promise<string | null> {
  const vault = await earnVault();
  const mint = await withRpc((rpc) => rpc.getAccountInfo(address(vault.jlMint), { encoding: "base64", commitment: "confirmed" }).send());
  if (!mint.value) return null;
  return associatedTokenAddress(address(owner), address(vault.jlMint), address(mint.value.owner));
}

const sameKey = (a: Uint8Array, b: string) => getAddressDecoder().decode(a) === b;

export async function buildEarn(input: { kind: "deposit" | "withdraw"; owner: string; amountBase: bigint | "max" }): Promise<BuiltEarn> {
  assertMainnet();
  const token = usdc();
  let amount: bigint;
  if (input.amountBase === "max") {
    if (input.kind !== "withdraw") throw new ApiError(400, "Enter an amount.");
    amount = BigInt((await earnPosition(input.owner)).underlyingBase);
  } else {
    amount = input.amountBase;
  }
  if (amount <= 0n) throw new ApiError(400, input.kind === "withdraw" ? "Nothing to withdraw." : "Enter an amount.");

  let hold: string | null = null;
  if (input.kind === "deposit") {
    const fx = await getFx();
    await assertSpendable(input.owner, token, amount);
    // Held against today's limit; /api/earn/record keeps it for the day once it lands.
    hold = await reserveDailyCap({ wallet: input.owner, amountSen: valueSen(token, amount, fx), kind: "earn", expiresAt: new Date(Date.now() + SEND_HOLD_MS), fx });
  }
  try {
    const built = await buildChecked(input.kind, input.owner, token, amount);
    return hold ? { ...built, holdId: hold } : built;
  } catch (e) {
    if (hold) await releaseHold(hold).catch(() => undefined);
    throw e;
  }
}

async function buildChecked(kind: "deposit" | "withdraw", owner: string, token: ReturnType<typeof usdc>, amount: bigint): Promise<BuiltEarn> {
  const { transaction } = await lendFetch<{ transaction: string }>(`/earn/${kind}`, {
    method: "POST",
    body: JSON.stringify({ asset: token.mint, amount: amount.toString(), signer: owner }),
  });
  if (typeof transaction !== "string") throw new EarnUnavailableError();
  inspectLendTransaction(transaction, owner);

  // Before and after (simulated): USDC in the owner's own account, and the
  // vault shares the deposit buys (or the withdrawal burns).
  const ata = await associatedTokenAddress(address(owner), address(token.mint), address(token.tokenProgram));
  const shares = await shareAccount(owner);
  const watch = shares ? [ata, shares] : [ata];
  const pre = await withRpc((rpc) => rpc.getMultipleAccounts(watch.map((a) => address(a)), { encoding: "base64", commitment: "confirmed" }).send());
  const before = tokenAccountAmount(pre.value[0] ? pre.value[0].data[0] : null) ?? 0n;
  const sharesBefore = tokenAccountAmount(pre.value[1] ? pre.value[1].data[0] : null) ?? 0n;
  // With sponsored fees the owner may hold no SOL: test-run with the sim fee payer.
  const sim = await simulateWireAs(transaction as Base64EncodedWireTransaction, address(owner), watch);
  const { accounts, lamports: _lamports, ...simulation } = sim;
  void _lamports;
  const fail = (reason: string): BuiltEarn => ({ wire: transaction, kind, amountBase: amount.toString(), simulation: { ...simulation, ok: false, error: reason } });
  if (!simulation.ok) return { wire: transaction, kind, amountBase: amount.toString(), simulation };

  const after = tokenAccountAmount(accounts[0] ?? null) ?? 0n;
  const check = checkEarnBalanceChange(kind, before, after, amount);
  if (!check.ok) return fail(check.reason);
  // The USDC account must still be the owner's alone: no new owner, no delegate.
  const auth = accounts[0] ? tokenAccountAuthorities(Buffer.from(accounts[0], "base64")) : null;
  if (!auth || !sameKey(auth.owner, owner) || auth.hasDelegate) return fail("Jupiter Lend's transaction would change who controls your USDC.");
  if (shares) {
    const sharesAfter = tokenAccountAmount(accounts[1] ?? null) ?? 0n;
    if (kind === "deposit" ? sharesAfter <= sharesBefore : sharesAfter >= sharesBefore) {
      return fail(kind === "deposit" ? "The test run didn't add Earn shares to your account." : "The test run didn't take Earn shares from your account.");
    }
    const sAuth = accounts[1] ? tokenAccountAuthorities(Buffer.from(accounts[1], "base64")) : null;
    if (sAuth && (!sameKey(sAuth.owner, owner) || sAuth.hasDelegate)) return fail("Jupiter Lend's transaction would change who controls your Earn shares.");
  }
  return { wire: transaction, kind, amountBase: amount.toString(), simulation };
}

/**
 * Count a landed Earn deposit toward today's limit: the owner's USDC went
 * down by `amount` in a successful transaction that called Jupiter Lend.
 * Repeats are harmless (one hold per transaction).
 */
export async function recordEarnDeposit(owner: string, signature: string): Promise<{ status: "recorded" | "pending" | "rejected" }> {
  assertMainnet();
  const token = usdc();
  const tx = await withRpc((rpc) =>
    rpc
      .getTransaction(signature as Parameters<typeof rpc.getTransaction>[0], { commitment: "confirmed", maxSupportedTransactionVersion: 0, encoding: "json" })
      .send(),
  );
  if (!tx?.meta) return { status: "pending" };
  if (tx.meta.err) return { status: "rejected" };
  const callsLend = (tx.meta.logMessages ?? []).some((l) => l.startsWith("Program jup3YeL8QhtSx1e253b2FDvsMNC87fDrgQZivbrndc9 invoke"));
  const bal = (list: typeof tx.meta.preTokenBalances) =>
    (list ?? []).filter((b) => b.owner === owner && b.mint === token.mint).reduce((t, b) => t + BigInt(b.uiTokenAmount.amount), 0n);
  const spent = bal(tx.meta.preTokenBalances) - bal(tx.meta.postTokenBalances);
  if (!callsLend || spent <= 0n) return { status: "rejected" };
  const fx = await getFx();
  await keepHoldForDay({ wallet: owner, amountSen: valueSen(token, spent, fx), txSig: signature });
  return { status: "recorded" };
}
