// Find money that arrived in a wallet from someone else, in a jsonParsed
// transaction (getTransaction, encoding "jsonParsed"). Pure, so the scanner,
// the webhook and the tests agree.
//
// A deposit is a transaction the owner did NOT sign that raised the owner's
// balance of a token. Anything the owner signed (an Earn withdrawal, a swap,
// a payment) is their own action, not money coming in.

export interface ParsedTokenBalance {
  accountIndex: number;
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string };
}

export interface ParsedTransaction {
  meta: {
    err: unknown;
    preTokenBalances?: ParsedTokenBalance[] | null;
    postTokenBalances?: ParsedTokenBalance[] | null;
  } | null;
  transaction: {
    message: { accountKeys: Array<{ pubkey: string; signer: boolean } | string> };
  };
}

export interface Incoming {
  mint: string;
  amountBase: bigint;
  /** The wallet whose balance of the same token fell the most, if any. */
  source: string | null;
}

function deltas(tx: ParsedTransaction): Map<string, Map<string, bigint>> {
  // mint -> owner -> post - pre
  const out = new Map<string, Map<string, bigint>>();
  const add = (b: ParsedTokenBalance, sign: 1n | -1n) => {
    if (!b.owner || !/^\d+$/.test(b.uiTokenAmount.amount)) return;
    const byOwner = out.get(b.mint) ?? new Map<string, bigint>();
    byOwner.set(b.owner, (byOwner.get(b.owner) ?? 0n) + sign * BigInt(b.uiTokenAmount.amount));
    out.set(b.mint, byOwner);
  };
  for (const b of tx.meta?.preTokenBalances ?? []) add(b, -1n);
  for (const b of tx.meta?.postTokenBalances ?? []) add(b, 1n);
  return out;
}

export function signersOf(tx: ParsedTransaction): string[] {
  return tx.transaction.message.accountKeys.filter((k) => typeof k !== "string" && k.signer).map((k) => (k as { pubkey: string }).pubkey);
}

export function incomingTransfers(tx: ParsedTransaction, owner: string): Incoming[] {
  if (!tx.meta || tx.meta.err) return [];
  if (signersOf(tx).includes(owner)) return [];
  const result: Incoming[] = [];
  for (const [mint, byOwner] of deltas(tx)) {
    const mine = byOwner.get(owner) ?? 0n;
    if (mine <= 0n) continue;
    let source: string | null = null;
    let biggestDrop = 0n;
    for (const [who, d] of byOwner) {
      if (who !== owner && d < biggestDrop) {
        biggestDrop = d;
        source = who;
      }
    }
    result.push({ mint, amountBase: mine, source });
  }
  return result;
}
