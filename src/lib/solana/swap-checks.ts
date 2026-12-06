// What Splashz accepts from Jupiter before a user is asked to sign. Pure, so
// the server and the tests agree. Jupiter is trusted to route the swap, not
// to decide who signs, which accounts get authority, or where money goes:
// the simulation then checks the amounts.

export const JUPITER_SWAP_PROGRAM = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";
export const ATA_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const COMPUTE_BUDGET_PROGRAM = "ComputeBudget111111111111111111111111111111";
export const SYSTEM_PROGRAM = "11111111111111111111111111111111";

/** SPL Token instruction tags that hand over control of an account. */
const TOKEN_APPROVE = 4;
const TOKEN_SET_AUTHORITY = 6;
const TOKEN_CLOSE_ACCOUNT = 9;
const TOKEN_APPROVE_CHECKED = 13;
const TOKEN_SYNC_NATIVE = 17;

/** System program instructions that move SOL or ownership (u32 LE tags). */
const SYSTEM_MOVES = new Set([1 /* Assign */, 2 /* Transfer */, 10 /* AssignWithSeed */, 11 /* TransferWithSeed */]);

export interface IxView {
  program: string;
  data: ArrayLike<number>;
  /** Account addresses in order, and whether each signs. */
  accounts: Array<{ address: string; signer: boolean }>;
}

const isToken = (p: string) => p === TOKEN_PROGRAM || p === TOKEN_2022_PROGRAM;

/**
 * Jupiter's swap instructions for `owner`: only Jupiter's own program, the
 * associated-token-account program (create), and SyncNative; nobody but the
 * owner signs. Returns why not, or null when they're fine.
 */
export function checkSwapInstructions(ixs: IxView[], owner: string): string | null {
  for (const ix of ixs) {
    if (ix.accounts.some((a) => a.signer && a.address !== owner)) return "Jupiter's swap asked for another signer.";
    if (ix.program === JUPITER_SWAP_PROGRAM) continue;
    if (ix.program === COMPUTE_BUDGET_PROGRAM) continue;
    if (ix.program === ATA_PROGRAM) {
      // Create (0, or no data) and CreateIdempotent (1) only.
      if (ix.data.length === 0 || ix.data[0] === 0 || ix.data[0] === 1) continue;
      return "Jupiter's swap had an account instruction we don't expect.";
    }
    if (isToken(ix.program) && ix.data[0] === TOKEN_SYNC_NATIVE) continue;
    return "Jupiter's swap called a program we don't expect.";
  }
  return null;
}

/**
 * A Jupiter Lend transaction's own instructions (already limited to the Lend
 * program set): no approvals or authority changes on token accounts, no
 * closing an account to someone else, no SOL moved by the System program.
 */
export function checkLendInstructions(ixs: IxView[], owner: string): string | null {
  for (const ix of ixs) {
    if (isToken(ix.program)) {
      const tag = ix.data[0];
      if (tag === TOKEN_APPROVE || tag === TOKEN_APPROVE_CHECKED || tag === TOKEN_SET_AUTHORITY) {
        return "Jupiter Lend's transaction tried to give control of a token account away.";
      }
      // CloseAccount: [account, destination, owner]. Rent may only go back to the owner.
      if (tag === TOKEN_CLOSE_ACCOUNT && ix.accounts[1]?.address !== owner) {
        return "Jupiter Lend's transaction tried to close an account to someone else.";
      }
    }
    if (ix.program === SYSTEM_PROGRAM && ix.data.length >= 4) {
      const tag = ix.data[0]! | (ix.data[1]! << 8) | (ix.data[2]! << 16) | (ix.data[3]! << 24);
      if (SYSTEM_MOVES.has(tag)) return "Jupiter Lend's transaction tried to move SOL.";
    }
  }
  return null;
}

export interface QuoteLike {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold: string;
  swapMode: string;
  slippageBps: number;
}

/**
 * A Jupiter quote is the one asked for: same mints and mode, the exact side
 * equal to the request, slippage no wider than asked, and a threshold on the
 * right side of the quoted amount within that slippage (+1 base unit for
 * rounding). Returns why not, or null when it's fine.
 */
export function checkQuote(
  q: QuoteLike,
  want: { inputMint: string; outputMint: string; swapMode: "ExactIn" | "ExactOut"; amount: bigint; slippageBps: number },
): string | null {
  if (q.inputMint !== want.inputMint || q.outputMint !== want.outputMint) return "Jupiter quoted different tokens.";
  if (q.swapMode !== want.swapMode) return "Jupiter quoted a different kind of swap.";
  if (!/^\d+$/.test(q.inAmount) || !/^\d+$/.test(q.outAmount) || !/^\d+$/.test(q.otherAmountThreshold)) return "Jupiter's quote had bad amounts.";
  if (!(Number.isInteger(q.slippageBps) && q.slippageBps >= 0 && q.slippageBps <= want.slippageBps)) return "Jupiter's quote allows more slippage than asked.";
  const inAmt = BigInt(q.inAmount);
  const outAmt = BigInt(q.outAmount);
  const threshold = BigInt(q.otherAmountThreshold);
  const slip = BigInt(want.slippageBps);
  if (inAmt <= 0n || outAmt <= 0n) return "Jupiter's quote had bad amounts.";
  if (want.swapMode === "ExactOut") {
    if (outAmt !== want.amount) return "Jupiter quoted a different amount.";
    // The most the user can spend.
    if (threshold < inAmt || threshold > (inAmt * (10_000n + slip)) / 10_000n + 1n) return "Jupiter's spending cap doesn't match the quote.";
  } else {
    if (inAmt !== want.amount) return "Jupiter quoted a different amount.";
    // The least the user gets.
    if (threshold > outAmt || threshold + 1n < (outAmt * (10_000n - slip)) / 10_000n) return "Jupiter's minimum doesn't match the quote.";
  }
  return null;
}

/** A classic SPL token account's owner and delegate (bytes 32..64 and the COption at 72). */
export function tokenAccountAuthorities(data: Uint8Array): { owner: Uint8Array; hasDelegate: boolean } | null {
  if (data.length < 108) return null;
  const tag = data[72]! | (data[73]! << 8) | (data[74]! << 16) | (data[75]! << 24);
  return { owner: data.subarray(32, 64), hasDelegate: tag !== 0 };
}
