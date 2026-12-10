import type { Cluster } from "@/lib/config";

export type TokenSymbol = "USDC" | "USDT" | "MYRC";

export interface TokenInfo {
  symbol: TokenSymbol;
  mint: string;
  decimals: number;
  /** Classic SPL Token program for all three; checked on mainnet 5 Dec 2026. */
  tokenProgram: string;
  /** What one whole token is worth in its own currency. */
  peg: "USD" | "MYR";
  name: string;
  /** Coin badge colour until the CoinGecko image loads (spec 7a). */
  badge: string;
}

export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

const MAINNET: TokenInfo[] = [
  {
    symbol: "USDC",
    mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    decimals: 6,
    tokenProgram: TOKEN_PROGRAM,
    peg: "USD",
    name: "US dollar stablecoin",
    badge: "var(--orb-blue)",
  },
  {
    symbol: "USDT",
    mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
    decimals: 6,
    tokenProgram: TOKEN_PROGRAM,
    peg: "USD",
    name: "US dollar stablecoin",
    badge: "var(--orb-green)",
  },
  {
    symbol: "MYRC",
    mint: "myrcAs6bpP2g5oGHZ3qpgrfZQAFkbo9KUHdqYDXMjGv",
    decimals: 6,
    tokenProgram: TOKEN_PROGRAM,
    peg: "MYR",
    name: "Ringgit stablecoin",
    badge: "var(--orb-gold)",
  },
];

// Devnet has no MYRC, so judge mode pays the demo shop in devnet USDC
// (Circle's devnet mint, free from the Circle faucet). The UI says so.
const DEVNET: TokenInfo[] = [
  {
    symbol: "USDC",
    mint: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
    decimals: 6,
    tokenProgram: TOKEN_PROGRAM,
    peg: "USD",
    name: "US dollar stablecoin (devnet)",
    badge: "var(--orb-blue)",
  },
];

/** Wrapped SOL: Jupiter quotes native SOL by this mint. */
export const WSOL_MINT = "So11111111111111111111111111111111111111112";

/**
 * JupSOL, the liquid staking token Stake SOL (D50) swaps into. Mainnet only,
 * and deliberately not in `tokensFor`: it isn't a payment token, so it never
 * shows up in Send, Receive, Cash out or the RM balance total.
 *
 * Verified 9 Dec 2026 from two primary sources:
 * - Jupiter Token API v2 (lite-api.jup.ag/tokens/v2/search): "Jupiter Staked
 *   SOL", symbol JupSOL, isVerified true, 9 decimals, classic SPL Token
 *   program, freeze authority disabled, mint authority
 *   EMjuABxELpYWYEwjkKmQKBNCwdaFAy4QYAs6W9bDQDNw.
 * - The mint account on mainnet (getAccountInfo): owner TokenkegQ…, 9
 *   decimals, freezeAuthority null, same mint authority.
 * - The stake pool account 8VpRhuxa… (owner SPMBzsVU…, the SPL stake pool
 *   program deployment JupSOL uses) has pool_mint = this mint, and its
 *   withdraw-authority PDA (seeds [pool, "withdraw"], bump 255) is exactly
 *   the mint authority above. So only that stake pool can mint JupSOL.
 */
export const JUPSOL = {
  symbol: "JupSOL",
  mint: "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v",
  decimals: 9,
  tokenProgram: TOKEN_PROGRAM,
  name: "Jupiter Staked SOL",
  /** The SPL stake pool behind JupSOL (its SOL value per JupSOL). */
  stakePool: "8VpRhuxa7sUUepdY3kQiTmX9rS5vx4WgaXiAnXq4KCtr",
  /** The program that owns that pool account (checked 9 Dec 2026). */
  stakePoolProgram: "SPMBzsVUuoHA4Jm6KunbsotaahvVikZs1JyTW6iJvbn",
} as const;

export function tokensFor(cluster: Cluster): TokenInfo[] {
  return cluster === "mainnet-beta" ? MAINNET : DEVNET;
}

export function tokenByMint(cluster: Cluster, mint: string): TokenInfo | undefined {
  return tokensFor(cluster).find((t) => t.mint === mint);
}

export function tokenBySymbol(cluster: Cluster, symbol: TokenSymbol): TokenInfo | undefined {
  return tokensFor(cluster).find((t) => t.symbol === symbol);
}

/** The token a café settles in: MYRC on mainnet, USDC on devnet. */
export function settlementToken(cluster: Cluster): TokenInfo {
  const t = tokenBySymbol(cluster, cluster === "mainnet-beta" ? "MYRC" : "USDC");
  if (!t) throw new Error("no settlement token for cluster");
  return t;
}

/**
 * A token a customer can pay a café with: USDC (swapped to MYRC, D31) or
 * MYRC direct. Returns null when the cluster doesn't have it (devnet has no MYRC).
 */
export function payToken(cluster: Cluster, symbol: "USDC" | "MYRC" = "USDC"): TokenInfo | null {
  return tokenBySymbol(cluster, symbol) ?? null;
}
