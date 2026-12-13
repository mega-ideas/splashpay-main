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
import { TOKEN_2022_PROGRAM, TOKEN_PROGRAM, tokenBySymbol } from "@/lib/solana/tokens";
import {
  SPOT_SLIPPAGE_BPS,
  checkSpotChange,
  senToCoinBase,
  spotQuoteAgrees,
  spotRefusal,
  spotTradable,
  valueInSen,
  type Side,
} from "@/lib/spot";

// Spot: buy or sell a coin with USDC, as the user's own Jupiter swap.
//
// Non-custodial throughout, and this file is where that is enforced rather
// than asserted. USDC leaves the user's own account, the coin lands in the
// user's own account, both legs are in the one transaction they sign, and the
// simulation checks the destination balance actually moved before the
// transaction is handed back. Splashz owns no account on either side and
// takes no fee. See src/lib/spot.ts for the guards and the money math.

/** Extensions that make a Token-2022 mint unsafe to route: the amount that
 *  arrives is not the amount quoted, so a quote would be a lie. Same rule the
 *  splash_pay program applies to payment mints (D43). */
const REFUSED_EXTENSIONS = new Set(["transferFeeConfig", "transferHook", "permanentDelegate", "confidentialTransferMint"]);

interface MintInfo {
  decimals: number;
  tokenProgram: string;
}

/**
 * Read a mint from the chain. CoinGecko does not carry decimals, and a buy
 * has no token account to read them from, so this is the only authoritative
 * source for the amount maths.
 */
async function readMint(mint: string): Promise<MintInfo> {
  const res = await withRpc((rpc) => rpc.getAccountInfo(address(mint), { encoding: "jsonParsed", commitment: "confirmed" }).send());
  const acct = res.value;
  if (!acct) throw new ApiError(404, "That coin doesn't exist on Solana.");
  const owner = String(acct.owner);
  if (owner !== TOKEN_PROGRAM && owner !== TOKEN_2022_PROGRAM) throw new ApiError(409, "That address isn't a token Splashz can trade.");
  const parsed = (acct.data as { parsed?: { info?: { decimals?: number; extensions?: Array<{ extension?: string }> } } }).parsed?.info;
  if (typeof parsed?.decimals !== "number") throw new ApiError(502, "Solana returned a mint Splashz couldn't read.");
  for (const e of parsed.extensions ?? []) {
    if (e.extension && REFUSED_EXTENSIONS.has(e.extension)) {
      throw new ApiError(409, "This coin changes the amount on transfer, so Splashz can't quote it honestly.");
    }
  }
  return { decimals: parsed.decimals, tokenProgram: owner };
}

function usdc() {
  const t = tokenBySymbol(publicConfig.cluster, "USDC");
  if (!t) throw new ApiError(409, "USDC isn't available on this network.");
  return t;
}

function mainnetOnly() {
  if (publicConfig.cluster !== "mainnet-beta") {
    throw new ApiError(409, "Spot uses Jupiter on mainnet, so it's off in judge mode.");
  }
}

export interface SpotPreview {
  side: Side;
  mint: string;
  name: string | null;
  symbol: string | null;
  imageUrl: string | null;
  decimals: number;
  /** What the user spends, in base units of the token going in. */
  inBase: string;
  /** What Jupiter expects to deliver, in base units of the token coming out. */
  outBase: string;
  /** The least that may be delivered before the swap reverts. */
  minOutBase: string;
  /** The trade's size in sen, so the UI can show RM without re-deriving it. */
  sen: string;
  route: string;
  priceAsOf: string;
}

/**
 * Work out both legs of a trade: how much goes in, and what Jupiter says
 * comes out. Shared by the preview and the build so the number the user
 * reads and the number they sign come from the same code.
 */
async function priceTrade(mint: string, side: Side, amountSen: bigint) {
  const [price, meta, fx, info] = await Promise.all([
    getSolanaTokenMyr(mint),
    getSolanaTokenMeta(mint),
    getFx(),
    readMint(mint),
  ]);
  const check = spotTradable({ liquidityUsd: meta.liquidityUsd, valueSen: price.myr ? amountSen : null });
  if (!check.ok) throw new ApiError(409, spotRefusal(check.why));

  const out = usdc();
  // A buy spends USDC and receives the coin; a sell is the mirror of that.
  const inMint = side === "buy" ? out.mint : mint;
  const outMint = side === "buy" ? mint : out.mint;
  const inBase = side === "buy" ? senToTokenBase(out, amountSen, fx) : senToCoinBase(amountSen, price.myr!, info.decimals);
  if (inBase <= 0n) throw new ApiError(409, "That amount is too small to trade.");
  // What the other side should be worth, priced by CoinGecko, before Jupiter
  // is asked. If the two disagree by more than 3% the trade is refused.
  const expectedOut = side === "buy" ? senToCoinBase(amountSen, price.myr!, info.decimals) : senToTokenBase(out, amountSen, fx);

  const quote = await quoteExactIn({ inputMint: inMint, outputMint: outMint, inAmount: inBase, slippageBps: SPOT_SLIPPAGE_BPS });
  const outBase = BigInt(quote.outAmount);
  if (!spotQuoteAgrees(outBase, expectedOut)) {
    throw new ApiError(409, "Jupiter's price is too far from CoinGecko's right now. Try again in a minute.");
  }
  const route = quote.routePlan.map((r) => r.swapInfo.label).filter(Boolean).join(" \u2192 ") || "Jupiter";
  return { price, meta, fx, info, quote, route, inBase, outBase, outToken: out, outMint };
}

/** A priced preview. Builds nothing and signs nothing: this is what the sheet shows. */
export async function spotPreview(mint: string, side: Side, amountSen: bigint): Promise<SpotPreview> {
  mainnetOnly();
  const t = await priceTrade(mint, side, amountSen);
  return {
    side,
    mint,
    name: t.meta.name,
    symbol: t.meta.symbol,
    imageUrl: t.meta.imageUrl,
    decimals: t.info.decimals,
    inBase: t.inBase.toString(),
    outBase: t.outBase.toString(),
    minOutBase: BigInt(t.quote.otherAmountThreshold).toString(),
    sen: amountSen.toString(),
    route: t.route,
    priceAsOf: t.fx.asOf.toISOString(),
  };
}

export interface BuiltSpot extends BuiltTransaction, SpotPreview {}

/**
 * Build the transaction for a trade, simulate it, and only hand it back if
 * the simulation shows the coin actually arriving in the user's own account.
 */
export async function buildSpot(owner: string, mint: string, side: Side, amountSen: bigint): Promise<BuiltSpot> {
  mainnetOnly();

  // Selling a coin that arrived from outside is subject to the same deposit
  // screening as Convert: money Splashz could not accept is not tradable
  // either, and it stays in the user's wallet untouched.
  if (side === "sell") {
    await scanDeposits(owner).catch(() => 0);
    const hold = await heldBack(owner, mint);
    if (hold.rejected > 0n) throw new ApiError(409, "Splashz can't trade money from a deposit it couldn't accept. It's still in your wallet.");
    if (hold.total > 0n) throw new ApiError(409, "This coin arrived recently and is still being checked (about 5 minutes). Try again once it's done.");
  }

  const t = await priceTrade(mint, side, amountSen);
  const minOut = BigInt(t.quote.otherAmountThreshold);
  const swap = await swapInstructions(t.quote, owner);

  // Nobody but the user may be asked to approve this. A route that wants a
  // second signer is refused outright rather than shown and left to fail.
  for (const ix of swap.instructions) {
    for (const a of ix.accounts ?? []) {
      if (isSignerRole(a.role) && a.address !== owner) throw new ApiError(502, "Jupiter's swap asked for another signer, so Splashz stopped.");
    }
  }

  // The account the proceeds must land in - the user's own, always.
  const outProgram = side === "buy" ? t.info.tokenProgram : t.outToken.tokenProgram;
  const outAta = await associatedTokenAddress(address(owner), address(t.outMint), address(outProgram));
  const pre = await withRpc((rpc) => rpc.getAccountInfo(outAta, { encoding: "base64", commitment: "confirmed" }).send());
  const before = tokenAccountAmount(pre.value ? pre.value.data[0] : null) ?? 0n;

  const ixs: Instruction[] = [getSetComputeUnitLimitInstruction({ units: 400_000 }), ...swap.instructions];
  const { built, accounts } = await buildSimulateWatching(
    { payer: address(owner), instructions: ixs, lookupTables: swap.lookupTables },
    [outAta],
  );
  let simulation = built.simulation;
  if (simulation.ok) {
    const after = tokenAccountAmount(accounts[0] ?? null) ?? 0n;
    const symbol = side === "buy" ? (t.meta.symbol ?? "coin") : "USDC";
    const change = checkSpotChange(before, after, minOut, symbol);
    if (!change.ok) simulation = { ...simulation, ok: false, error: change.reason };
  }

  return {
    ...built,
    simulation,
    side,
    mint,
    name: t.meta.name,
    symbol: t.meta.symbol,
    imageUrl: t.meta.imageUrl,
    decimals: t.info.decimals,
    inBase: t.inBase.toString(),
    outBase: t.outBase.toString(),
    minOutBase: minOut.toString(),
    sen: amountSen.toString(),
    route: t.route,
    priceAsOf: t.fx.asOf.toISOString(),
  };
}

/** What the user holds of a coin, in sen, so Sell can offer "all of it". */
export async function spotHolding(owner: string, mint: string): Promise<{ amountBase: string; sen: string; decimals: number } | null> {
  const info = await readMint(mint).catch(() => null);
  if (!info) return null;
  const ata = await associatedTokenAddress(address(owner), address(mint), address(info.tokenProgram));
  const acct = await withRpc((rpc) => rpc.getAccountInfo(ata, { encoding: "base64", commitment: "confirmed" }).send());
  const amountBase = tokenAccountAmount(acct.value ? acct.value.data[0] : null) ?? 0n;
  if (amountBase === 0n) return null;
  const price = await getSolanaTokenMyr(mint).catch(() => null);
  if (!price?.myr) return null;
  return { amountBase: amountBase.toString(), sen: valueInSen(amountBase, info.decimals, price.myr).toString(), decimals: info.decimals };
}
