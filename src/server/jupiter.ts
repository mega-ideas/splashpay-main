import "server-only";
import { AccountRole, address, type Instruction } from "@solana/kit";
import { serverEnv } from "@/server/env";
import { checkQuote, checkSwapInstructions } from "@/lib/solana/swap-checks";

// Jupiter Swap API, server side so the API key stays here. ExactOut: the
// customer's USDC buys exactly the bill in MYRC, delivered to the customer's
// own MYRC account; the splash_pay `pay` instruction then moves it to the
// café in the same transaction. Endpoint base is configurable because
// Jupiter versions its API (spec: check the current endpoint on day one).
//
// What Jupiter returns is checked before anyone signs it: the quote must be
// the one asked for, and the instructions may only call Jupiter, create the
// user's token accounts, and be signed by the user alone (swap-checks.ts).

const BASE = process.env.JUPITER_API_BASE || "https://api.jup.ag/swap/v1";

export interface JupiterQuote {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold: string;
  swapMode: "ExactIn" | "ExactOut";
  slippageBps: number;
  priceImpactPct: string;
  routePlan: Array<{ swapInfo: { label?: string } }>;
  [k: string]: unknown;
}

interface RawIx {
  programId: string;
  accounts: Array<{ pubkey: string; isSigner: boolean; isWritable: boolean }>;
  data: string;
}

interface SwapInstructions {
  setupInstructions?: RawIx[];
  swapInstruction: RawIx;
  cleanupInstruction?: RawIx | null;
  addressLookupTableAddresses?: string[];
}

function headers(): Record<string, string> {
  const key = serverEnv().JUPITER_API_KEY;
  return { "content-type": "application/json", ...(key ? { "x-api-key": key } : {}) };
}

export class SwapUnavailableError extends Error {}

type QuoteWant = Parameters<typeof checkQuote>[1];

async function quote(params: Record<string, string>, want: QuoteWant): Promise<JupiterQuote> {
  const q = new URLSearchParams({ ...params, restrictIntermediateTokens: "true" });
  const res = await fetch(`${BASE}/quote?${q}`, { headers: headers(), signal: AbortSignal.timeout(8_000), cache: "no-store" });
  if (!res.ok) throw new SwapUnavailableError(`Jupiter quote failed (${res.status})`);
  const body = (await res.json()) as JupiterQuote;
  if (!body.inAmount || !/^\d+$/.test(body.inAmount) || !/^\d+$/.test(body.outAmount ?? "")) throw new SwapUnavailableError("Jupiter returned no route");
  // The quote goes back to Jupiter to build the swap, and its threshold caps
  // what the user spends: it must be the one asked for.
  const bad = checkQuote(body, want);
  if (bad) throw new SwapUnavailableError(bad);
  return body;
}

export async function quoteExactOut(params: {
  inputMint: string;
  outputMint: string;
  outAmount: bigint;
  slippageBps: number;
  maxAccounts?: number;
}): Promise<JupiterQuote> {
  return quote(
    {
      inputMint: params.inputMint,
      outputMint: params.outputMint,
      amount: params.outAmount.toString(),
      swapMode: "ExactOut",
      slippageBps: String(params.slippageBps),
      // Leave room in the transaction for the ed25519 and pay instructions.
      maxAccounts: String(params.maxAccounts ?? 40),
    },
    { inputMint: params.inputMint, outputMint: params.outputMint, swapMode: "ExactOut", amount: params.outAmount, slippageBps: params.slippageBps },
  );
}

/** Sell exactly `inAmount` of a token (Convert to USDC). */
export async function quoteExactIn(params: { inputMint: string; outputMint: string; inAmount: bigint; slippageBps: number }): Promise<JupiterQuote> {
  return quote(
    {
      inputMint: params.inputMint,
      outputMint: params.outputMint,
      amount: params.inAmount.toString(),
      swapMode: "ExactIn",
      slippageBps: String(params.slippageBps),
      maxAccounts: "48",
    },
    { inputMint: params.inputMint, outputMint: params.outputMint, swapMode: "ExactIn", amount: params.inAmount, slippageBps: params.slippageBps },
  );
}

function toInstruction(ix: RawIx): Instruction {
  return {
    programAddress: address(ix.programId),
    accounts: ix.accounts.map((a) => ({
      address: address(a.pubkey),
      role: a.isSigner
        ? a.isWritable
          ? AccountRole.WRITABLE_SIGNER
          : AccountRole.READONLY_SIGNER
        : a.isWritable
          ? AccountRole.WRITABLE
          : AccountRole.READONLY,
    })),
    data: Uint8Array.from(Buffer.from(ix.data, "base64")),
  };
}

const TOKEN_PROGRAMS = new Set(["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"]);

/**
 * Remove token CloseAccount instructions (discriminator 9). Closing a token
 * account refunds its rent to the owner, so with sponsored fees a user could
 * open and close accounts on our sponsorship (Privy's Solana rent-refund
 * warning). Keeping the account open also saves the rent next time.
 */
export function dropCloseAccount(instructions: Instruction[]): Instruction[] {
  return instructions.filter((ix) => !(TOKEN_PROGRAMS.has(ix.programAddress) && ix.data?.[0] === 9));
}

const signs = (role: AccountRole) => role === AccountRole.READONLY_SIGNER || role === AccountRole.WRITABLE_SIGNER;

export async function swapInstructions(quote: JupiterQuote, userPublicKey: string) {
  const res = await fetch(`${BASE}/swap-instructions`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ quoteResponse: quote, userPublicKey, wrapAndUnwrapSol: false, dynamicComputeUnitLimit: false }),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!res.ok) throw new SwapUnavailableError(`Jupiter swap build failed (${res.status})`);
  const body = (await res.json()) as SwapInstructions;
  const instructions = dropCloseAccount([
    ...(body.setupInstructions ?? []).map(toInstruction),
    toInstruction(body.swapInstruction),
    ...(body.cleanupInstruction ? [toInstruction(body.cleanupInstruction)] : []),
  ]);
  const bad = checkSwapInstructions(
    instructions.map((ix) => ({
      program: ix.programAddress,
      data: ix.data ?? new Uint8Array(),
      accounts: (ix.accounts ?? []).map((a) => ({ address: a.address, signer: signs(a.role) })),
    })),
    userPublicKey,
  );
  if (bad) throw new SwapUnavailableError(bad);
  return {
    instructions,
    lookupTables: body.addressLookupTableAddresses ?? [],
    routeLabel: quote.routePlan.map((r) => r.swapInfo.label).filter(Boolean).join(" → ") || "Jupiter",
  };
}
