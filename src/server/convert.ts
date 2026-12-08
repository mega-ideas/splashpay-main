import "server-only";
import { address, isSignerRole, type Instruction } from "@solana/kit";
import { getSetComputeUnitLimitInstruction } from "@solana-program/compute-budget";
import { withRpc } from "@/server/solana";
import { ApiError } from "@/server/errors";
import { getFx, getSolanaTokenMeta, getSolanaTokenMyr } from "@/server/coingecko";
import { quoteExactIn, swapInstructions } from "@/server/jupiter";
import { buildSimulateWatching, tokenAccountAmount, type BuiltTransaction } from "@/server/tx";
import { heldBack, scanDeposits } from "@/server/deposits";
import { senToTokenBase } from "@/server/spend";
import { associatedTokenAddress } from "@/lib/solana/splash-pay";
import { publicConfig } from "@/lib/config";
import { RATE_SCALE } from "@/lib/money";
import { TOKEN_2022_PROGRAM, TOKEN_PROGRAM, tokenByMint, tokenBySymbol } from "@/lib/solana/tokens";
import { CONVERT_SLIPPAGE_BPS, checkConvertChange, convertOffer, quoteAgrees } from "@/lib/convert";

// "Convert to USDC?" for other tokens in the user's wallet (spec 5.3). Only
// tokens CoinGecko prices and that have real DEX liquidity are offered. The
// swap is the user's own Jupiter swap, USDC lands in their own account, and
// the deposit that brought the token in must have passed its checks first.

const MAX_OFFERS = 6;

interface Holding {
  mint: string;
  account: string;
  amountBase: bigint;
  decimals: number;
  tokenProgram: string;
}

async function holdings(owner: string): Promise<Holding[]> {
  const out: Holding[] = [];
  for (const programId of [TOKEN_PROGRAM, TOKEN_2022_PROGRAM]) {
    const res = await withRpc((rpc) =>
      rpc.getTokenAccountsByOwner(address(owner), { programId: address(programId) }, { encoding: "jsonParsed", commitment: "confirmed" }).send(),
    );
    for (const a of res.value) {
      const info = (a.account.data as { parsed?: { info?: { mint?: string; tokenAmount?: { amount?: string; decimals?: number } } } }).parsed?.info;
      const amount = info?.tokenAmount?.amount;
      if (!info?.mint || !amount || !/^\d+$/.test(amount) || amount === "0") continue;
      if (tokenByMint(publicConfig.cluster, info.mint)) continue; // USDC, USDT, MYRC stay as they are
      out.push({ mint: info.mint, account: String(a.pubkey), amountBase: BigInt(amount), decimals: info.tokenAmount?.decimals ?? 0, tokenProgram: programId });
    }
  }
  return out;
}

function usdc() {
  const t = tokenBySymbol(publicConfig.cluster, "USDC");
  if (!t) throw new ApiError(409, "USDC isn't available on this network.");
  return t;
}

function mainnetOnly() {
  if (publicConfig.cluster !== "mainnet-beta") throw new ApiError(409, "Convert uses Jupiter on mainnet, so it's off in judge mode.");
}

/** Value in sen of `amountBase` of a token priced at `myr` (1e8 fixed point per whole token). */
function senOf(amountBase: bigint, decimals: number, myr: bigint): bigint {
  return (amountBase * myr * 100n) / (10n ** BigInt(decimals) * RATE_SCALE);
}

export interface ConvertOffer {
  mint: string;
  name: string | null;
  symbol: string | null;
  imageUrl: string | null;
  decimals: number;
  amountBase: string;
  sen: string;
  /** "ready" can be converted; "checking" waits on the deposit check; "needs-source" waits on the user. */
  state: "ready" | "checking" | "rejected";
}

export async function listConvertOffers(owner: string): Promise<{ available: boolean; reason: string | null; offers: ConvertOffer[] }> {
  if (publicConfig.cluster !== "mainnet-beta") {
    return { available: false, reason: "Convert uses Jupiter on mainnet, so it's off in judge mode.", offers: [] };
  }
  const held = (await holdings(owner)).slice(0, 20);
  if (held.length === 0) return { available: true, reason: null, offers: [] };
  // The tokens came in as deposits too: record and screen them like any other.
  await scanDeposits(owner, { extraAccounts: held.map((h) => h.account) }).catch(() => 0);

  const offers: ConvertOffer[] = [];
  for (const h of held) {
    if (offers.length >= MAX_OFFERS) break;
    const [price, meta] = await Promise.all([getSolanaTokenMyr(h.mint).catch(() => null), getSolanaTokenMeta(h.mint).catch(() => null)]);
    const sen = price?.myr ? senOf(h.amountBase, h.decimals, price.myr) : null;
    if (!convertOffer({ liquidityUsd: meta?.liquidityUsd ?? null, valueSen: sen }).ok) continue; // unknown or thin: never offered
    const hold = await heldBack(owner, h.mint);
    offers.push({
      mint: h.mint,
      name: meta?.name ?? null,
      symbol: meta?.symbol ?? null,
      imageUrl: meta?.imageUrl ?? null,
      decimals: h.decimals,
      amountBase: h.amountBase.toString(),
      sen: sen!.toString(),
      state: hold.total === 0n ? "ready" : hold.rejected > 0n ? "rejected" : "checking",
    });
  }
  return { available: true, reason: null, offers };
}

export interface BuiltConvert extends BuiltTransaction {
  mint: string;
  symbol: string | null;
  decimals: number;
  inBase: string;
  outBase: string;
  minOutBase: string;
  sen: string;
  route: string;
  priceAsOf: string;
}

export async function buildConvert(owner: string, mint: string): Promise<BuiltConvert> {
  mainnetOnly();
  const h = (await holdings(owner)).find((x) => x.mint === mint);
  if (!h) throw new ApiError(404, "That token isn't in your wallet any more.");
  await scanDeposits(owner, { extraAccounts: [h.account] }).catch(() => 0);
  const hold = await heldBack(owner, mint);
  if (hold.rejected > 0n) throw new ApiError(409, "Splashz can't convert money from a deposit it couldn't accept. It's still in your wallet.");
  if (hold.total > 0n) throw new ApiError(409, "This token arrived recently and is still being checked (about 5 minutes). Try again once it's done.");

  const [price, meta, fx] = await Promise.all([getSolanaTokenMyr(mint), getSolanaTokenMeta(mint), getFx()]);
  if (!price.myr) throw new ApiError(409, "CoinGecko has no price for this token, so Splashz won't convert it.");
  const sen = senOf(h.amountBase, h.decimals, price.myr);
  const offer = convertOffer({ liquidityUsd: meta.liquidityUsd, valueSen: sen });
  if (!offer.ok) throw new ApiError(409, offer.why === "dust" ? "That's less than RM 1, too little to convert." : "This token doesn't have enough trading for a fair swap.");

  const out = usdc();
  const expected = senToTokenBase(out, sen, fx);
  const quote = await quoteExactIn({ inputMint: mint, outputMint: out.mint, inAmount: h.amountBase, slippageBps: CONVERT_SLIPPAGE_BPS });
  const outBase = BigInt(quote.outAmount);
  if (!quoteAgrees(outBase, expected)) throw new ApiError(409, "Jupiter's price is too far from CoinGecko's. Try again in a minute.");
  const minOut = BigInt(quote.otherAmountThreshold);

  const swap = await swapInstructions(quote, owner);
  // The user must be the only signer: nobody else can be asked to approve.
  for (const ix of swap.instructions) {
    for (const a of ix.accounts ?? []) {
      if (isSignerRole(a.role) && a.address !== owner) throw new ApiError(502, "Jupiter's swap asked for another signer, so Splashz stopped.");
    }
  }
  const usdcAta = await associatedTokenAddress(address(owner), address(out.mint), address(out.tokenProgram));
  const pre = await withRpc((rpc) => rpc.getAccountInfo(usdcAta, { encoding: "base64", commitment: "confirmed" }).send());
  const before = tokenAccountAmount(pre.value ? pre.value.data[0] : null) ?? 0n;

  const ixs: Instruction[] = [getSetComputeUnitLimitInstruction({ units: 400_000 }), ...swap.instructions];
  const { built, accounts } = await buildSimulateWatching({ payer: address(owner), instructions: ixs, lookupTables: swap.lookupTables }, [usdcAta]);
  let simulation = built.simulation;
  if (simulation.ok) {
    // USDC must land in the user's own account: Jupiter can't route it elsewhere.
    const after = tokenAccountAmount(accounts[0] ?? null) ?? 0n;
    const change = checkConvertChange(before, after, minOut);
    if (!change.ok) simulation = { ...simulation, ok: false, error: change.reason };
  }
  return {
    ...built,
    simulation,
    mint,
    symbol: meta.symbol,
    decimals: h.decimals,
    inBase: h.amountBase.toString(),
    outBase: outBase.toString(),
    minOutBase: minOut.toString(),
    sen: sen.toString(),
    route: swap.routeLabel,
    priceAsOf: fx.asOf.toISOString(),
  };
}
