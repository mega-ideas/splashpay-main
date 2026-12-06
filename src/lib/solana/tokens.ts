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
