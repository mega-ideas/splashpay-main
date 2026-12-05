import "server-only";
import { assertSpendable } from "@/server/deposits";
import { address, getCompiledTransactionMessageDecoder, getTransactionDecoder, type Base64EncodedWireTransaction } from "@solana/kit";
import { serverEnv } from "@/server/env";
import { withRpc } from "@/server/solana";
import { ApiError } from "@/server/errors";
import { getFx } from "@/server/coingecko";
import { enforceDailyCap, valueSen } from "@/server/spend";
import { simulateWire, tokenAccountAmount, type Simulation } from "@/server/tx";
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
  for (const ix of message.instructions) {
    const program = message.staticAccounts[ix.programAddressIndex];
    if (!program || !LEND_PROGRAMS.has(program)) throw new EarnUnavailableError("Jupiter Lend's transaction called a program we don't expect.");
  }
}

export interface BuiltEarn {
  wire: string;
  kind: "deposit" | "withdraw";
  amountBase: string;
  simulation: Simulation;
}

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

  if (input.kind === "deposit") {
    const fx = await getFx();
    await enforceDailyCap(input.owner, valueSen(token, amount, fx), fx);
    await assertSpendable(input.owner, token, amount);
  }

  const { transaction } = await lendFetch<{ transaction: string }>(`/earn/${input.kind}`, {
    method: "POST",
    body: JSON.stringify({ asset: token.mint, amount: amount.toString(), signer: input.owner }),
  });
  if (typeof transaction !== "string") throw new EarnUnavailableError();
  inspectLendTransaction(transaction, input.owner);

  // Before and after (simulated) USDC in the owner's own token account.
  const ata = await associatedTokenAddress(address(input.owner), address(token.mint), address(token.tokenProgram));
  const pre = await withRpc((rpc) => rpc.getAccountInfo(ata, { encoding: "base64", commitment: "confirmed" }).send());
  const before = tokenAccountAmount(pre.value ? pre.value.data[0] : null) ?? 0n;
  const sim = await simulateWire(transaction as Base64EncodedWireTransaction, { watch: [ata] });
  const { accounts, ...simulation } = sim;
  if (simulation.ok) {
    const after = tokenAccountAmount(accounts[0] ?? null) ?? 0n;
    const check = checkEarnBalanceChange(input.kind, before, after, amount);
    if (!check.ok) {
      return { wire: transaction, kind: input.kind, amountBase: amount.toString(), simulation: { ...simulation, ok: false, error: check.reason } };
    }
  }
  return { wire: transaction, kind: input.kind, amountBase: amount.toString(), simulation };
}
