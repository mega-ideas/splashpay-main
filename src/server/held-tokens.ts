import "server-only";
import { getSolanaTokenMeta, getFx } from "@/server/coingecko";
import { getTokenCheck, verdict, type Verdict } from "@/server/token-check";
import { address } from "@solana/kit";
import { withRpc } from "@/server/solana";
import { tokensFor, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from "@/lib/solana/tokens";
import { publicConfig } from "@/lib/config";

/**
 * Tokens a wallet holds that aren't on the app's allowlist.
 *
 * The balances route already reads every token account and then keeps only
 * the three it knows. Those discarded rows are the whole point of "deposit
 * anything": a person who bridged in wSOL, or was paid in some SPL token,
 * should see it, see what it's worth in ringgit, and be able to spend it -
 * with the checks attached, because an unknown token is exactly the kind
 * you want a verdict on before you spend it.
 *
 * Priced one at a time through CoinGecko's on-chain endpoint, which is the
 * same source the rest of the app uses. A token CoinGecko cannot price is
 * still listed, with no value and no verdict: hiding it would be worse,
 * because the person can see it in any explorer anyway.
 */

/** Never price more than this many unknown mints on one balance read. */
export const MAX_OTHER_TOKENS = 8;

export interface HeldToken {
  mint: string;
  /** Which token program owns the mint: the money path needs it to find the ATA. */
  tokenProgram: string;
  symbol: string | null;
  name: string | null;
  decimals: number;
  base: string;
  /** Ringgit value in sen, or null when CoinGecko has no price. */
  sen: string | null;
  imageUrl: string | null;
  /** US price per whole token, kept so a bill can be quoted in it. */
  priceUsd: number | null;
  /** The Part 3 verdict, or null when the checks could not be run. */
  verdict: Verdict | null;
  /** The one line that most decided the verdict, for a list row. */
  headline: string | null;
}

const ZERO = 0n;

/**
 * Value `base` units of a token at `usdPrice` dollars each, in sen.
 * Integers throughout: the price arrives as a decimal string, and is scaled
 * to 1e8 before it ever meets a balance.
 */
export function senFor(base: bigint, decimals: number, usdPrice: number, myrPerUsdFixed: bigint): bigint | null {
  if (base <= ZERO || !Number.isFinite(usdPrice) || usdPrice <= 0) return null;
  const priceFixed = BigInt(Math.round(usdPrice * 1e8));
  if (priceFixed <= ZERO) return null;
  // base * price(1e8) * myrPerUsd(1e8) / 10^decimals / 1e8 / 1e8 * 100 sen
  const scale = 10n ** BigInt(decimals);
  return (base * priceFixed * myrPerUsdFixed * 100n) / (scale * 100_000_000n * 100_000_000n);
}

/** Price and check the mints a wallet holds that the app doesn't already know. */
export async function describeHeldTokens(byMint: Map<string, { base: bigint; tokenProgram: string }>): Promise<HeldToken[]> {
  const known = new Set(tokensFor(publicConfig.cluster).map((t) => t.mint));
  const unknown = [...byMint.entries()]
    .filter(([mint, held]) => !known.has(mint) && held.base > ZERO)
    .slice(0, MAX_OTHER_TOKENS);
  if (unknown.length === 0) return [];

  let myrPerUsd = 0n;
  try {
    myrPerUsd = (await getFx()).myrPerUsdc;
  } catch {
    // No rate: the tokens still list, without a ringgit value.
  }

  return Promise.all(
    unknown.map(async ([mint, held]): Promise<HeldToken> => {
      const [metaRes, checkRes] = await Promise.allSettled([getSolanaTokenMeta(mint), getTokenCheck(mint)]);
      const meta = metaRes.status === "fulfilled" ? metaRes.value : null;
      const check = checkRes.status === "fulfilled" ? checkRes.value : null;
      const v = check ? verdict(check) : null;
      const decimals = meta?.decimals ?? 0;
      return {
        mint,
        tokenProgram: held.tokenProgram,
        symbol: meta?.symbol ?? check?.symbol ?? null,
        name: meta?.name ?? check?.name ?? null,
        decimals,
        base: held.base.toString(),
        sen:
          meta?.priceUsd && myrPerUsd > ZERO
            ? (senFor(held.base, decimals, meta.priceUsd, myrPerUsd)?.toString() ?? null)
            : null,
        imageUrl: meta?.imageUrl ?? null,
        priceUsd: meta?.priceUsd ?? null,
        verdict: v?.verdict ?? null,
        headline: v?.lines[0]?.text ?? null,
      };
    }),
  );
}

/**
 * Every token account a wallet owns, by mint, with the program that owns it.
 *
 * The balances route builds the same map inline; this is the version the
 * money path uses, so a pay option can be re-checked against the chain
 * rather than against what the browser said.
 */
export async function tokenAccountsOf(owner: string): Promise<Map<string, { base: bigint; tokenProgram: string }>> {
  const byMint = new Map<string, { base: bigint; tokenProgram: string }>();
  for (const programId of [TOKEN_PROGRAM, TOKEN_2022_PROGRAM]) {
    const res = await withRpc((rpc) =>
      rpc
        .getTokenAccountsByOwner(address(owner), { programId: address(programId) }, { encoding: "jsonParsed", commitment: "confirmed" })
        .send(),
    );
    for (const acct of res.value) {
      const info = (acct.account.data as { parsed?: { info?: { mint?: string; tokenAmount?: { amount?: string } } } }).parsed?.info;
      if (!info?.mint || !info.tokenAmount?.amount) continue;
      const prev = byMint.get(info.mint);
      byMint.set(info.mint, { base: (prev?.base ?? ZERO) + BigInt(info.tokenAmount.amount), tokenProgram: programId });
    }
  }
  return byMint;
}

/** The non-allowlisted tokens a wallet holds, priced and checked. */
export async function heldTokensOf(owner: string): Promise<HeldToken[]> {
  return describeHeldTokens(await tokenAccountsOf(owner));
}
