import "server-only";
import { address, createNoopSigner, getAddressDecoder, type Address, type Instruction } from "@solana/kit";
import { getSetComputeUnitLimitInstruction } from "@solana-program/compute-budget";
import { getAddMemoInstruction } from "@solana-program/memo";
import { getCreateAssociatedTokenIdempotentInstruction, getTransferCheckedInstruction } from "@solana-program/token";
import { withRpc } from "@/server/solana";
import { ApiError } from "@/server/errors";
import { buildAndSimulate, type BuiltTransaction } from "@/server/tx";
import { associatedTokenAddress } from "@/lib/solana/splash-pay";
import type { TokenInfo } from "@/lib/solana/tokens";
import { fetchObserved } from "@/server/orders";
import { verifyTransfer, type TransferCheck } from "@/lib/transfers/verify";

// Plain token transfers the user signs: send to a Splash user, cash out to
// their own exchange account. Wallet to wallet, nothing in between.

const SYSTEM_PROGRAM = "11111111111111111111111111111111";

export interface Destination {
  /** The wallet that owns the receiving token account. */
  owner: Address;
  /** The token account that receives. */
  tokenAccount: Address;
  /** True if that account doesn't exist yet and the transaction creates it. */
  create: boolean;
}

/**
 * Work out where tokens land for an address someone pasted. A wallet address
 * receives into its associated token account; some exchanges hand out the
 * token account itself, which is fine if it holds the right token.
 */
export async function resolveDestination(dest: string, token: TokenInfo): Promise<Destination> {
  const mint = address(token.mint);
  const program = address(token.tokenProgram);
  const info = await withRpc((rpc) => rpc.getAccountInfo(address(dest), { encoding: "base64", commitment: "confirmed" }).send());
  const acct = info.value;

  if (acct && acct.owner === program) {
    const data = Buffer.from(acct.data[0], "base64");
    if (data.length < 165) throw new ApiError(400, "That address isn't a wallet or a token account.");
    const dec = getAddressDecoder();
    const accountMint = dec.decode(data.subarray(0, 32));
    const accountOwner = dec.decode(data.subarray(32, 64));
    if (accountMint !== mint) throw new ApiError(400, `That address takes a different token, not ${token.symbol}. Copy the ${token.symbol} deposit address.`);
    return { owner: accountOwner, tokenAccount: address(dest), create: false };
  }
  if (acct && acct.owner !== SYSTEM_PROGRAM) {
    throw new ApiError(400, "That address belongs to a program, not a wallet. Copy the deposit address again.");
  }
  const ata = await associatedTokenAddress(address(dest), mint, program);
  const ataInfo = await withRpc((rpc) => rpc.getAccountInfo(ata, { encoding: "base64", commitment: "confirmed" }).send());
  return { owner: address(dest), tokenAccount: ata, create: ataInfo.value === null };
}

export async function buildTokenTransfer(input: {
  from: string;
  to: Destination;
  token: TokenInfo;
  amountBase: bigint;
  memo: string | null;
}): Promise<BuiltTransaction> {
  if (input.amountBase <= 0n) throw new ApiError(400, "Enter an amount.");
  if (input.to.owner === input.from) throw new ApiError(400, "That's your own wallet.");
  const from = address(input.from);
  const signer = createNoopSigner(from);
  const mint = address(input.token.mint);
  const tokenProgram = address(input.token.tokenProgram);
  const source = await associatedTokenAddress(from, mint, tokenProgram);

  const ixs: Instruction[] = [getSetComputeUnitLimitInstruction({ units: input.to.create ? 60_000 : 30_000 })];
  if (input.to.create) {
    // Rent for the receiver's token account (~0.002 SOL) comes from the sender.
    ixs.push(
      getCreateAssociatedTokenIdempotentInstruction({
        payer: signer,
        ata: input.to.tokenAccount,
        owner: input.to.owner,
        mint,
        tokenProgram,
      }),
    );
  }
  ixs.push(
    getTransferCheckedInstruction(
      { source, mint, destination: input.to.tokenAccount, authority: signer, amount: input.amountBase, decimals: input.token.decimals },
      { programAddress: tokenProgram },
    ),
  );
  if (input.memo) ixs.push(getAddMemoInstruction({ memo: input.memo }));
  return buildAndSimulate({ payer: from, instructions: ixs });
}

export type ObservedTransfer = { status: "pending" } | { status: "confirmed"; check: TransferCheck };

/** Read a sent transfer back from the chain and check it did what was asked. */
export async function observeTransfer(signature: string, want: { from: string; toOwner: string; mint: string; amountBase: bigint }): Promise<ObservedTransfer> {
  const tx = await fetchObserved(signature);
  if (!tx) return { status: "pending" };
  return { status: "confirmed", check: verifyTransfer(tx, want) };
}
