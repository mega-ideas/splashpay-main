// Public, build-time configuration. Nothing secret lives here: only
// NEXT_PUBLIC_* values, which are visible to every browser by design.

export type Cluster = "devnet" | "mainnet-beta";

function cluster(): Cluster {
  const v = process.env.NEXT_PUBLIC_SOLANA_CLUSTER;
  return v === "mainnet-beta" ? "mainnet-beta" : "devnet";
}

export const publicConfig = {
  cluster: cluster(),
  judgeMode: process.env.NEXT_PUBLIC_JUDGE_MODE !== "false",
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  privyAppId: process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? "",
  privyClientId: process.env.NEXT_PUBLIC_PRIVY_CLIENT_ID ?? "",
  /** Apple sign-in needs your own Apple OAuth credentials in Privy; off until they are added. */
  privyApple: process.env.NEXT_PUBLIC_PRIVY_APPLE_ENABLED === "true",
  programId: process.env.NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID ?? "",
} as const;

/** Privy's chain id for the configured cluster. */
export const privyChain = publicConfig.cluster === "mainnet-beta" ? "solana:mainnet" : "solana:devnet";

/** Public websocket endpoint (no key) used only for Privy's optional subscriptions. */
export const publicWsUrl =
  publicConfig.cluster === "mainnet-beta" ? "wss://api.mainnet-beta.solana.com" : "wss://api.devnet.solana.com";

export function solscanTx(signature: string): string {
  const suffix = publicConfig.cluster === "devnet" ? "?cluster=devnet" : "";
  return `https://solscan.io/tx/${signature}${suffix}`;
}

export function solscanAccount(address: string): string {
  const suffix = publicConfig.cluster === "devnet" ? "?cluster=devnet" : "";
  return `https://solscan.io/account/${address}${suffix}`;
}
