// Public, build-time configuration. Nothing secret lives here: only
// NEXT_PUBLIC_* values, which are visible to every browser by design.

export type Cluster = "devnet" | "mainnet-beta";

function cluster(): Cluster {
  const v = process.env.NEXT_PUBLIC_SOLANA_CLUSTER;
  return v === "mainnet-beta" ? "mainnet-beta" : "devnet";
}

/**
 * Judge mode is devnet only (spec 7): faucet money and an open demo shop.
 * On mainnet it is always off, whatever NEXT_PUBLIC_JUDGE_MODE says, so a
 * forgotten flag can't open the demo shop's feed to everyone.
 */
function judgeMode(): boolean {
  return cluster() === "devnet" && process.env.NEXT_PUBLIC_JUDGE_MODE !== "false";
}

export const publicConfig = {
  cluster: cluster(),
  judgeMode: judgeMode(),
  /**
   * Network fees are paid through Privy's gas sponsorship. Only "true" turns
   * it on: the dashboard needs TEE wallets, "Sponsor gas fees", Solana on the
   * chain list and client-side sponsorship allowed. Off means the user's own
   * SOL pays the fee and the screens say so.
   */
  feesSponsored: process.env.NEXT_PUBLIC_FEES_SPONSORED === "true",
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  privyAppId: process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? "",
  privyClientId: process.env.NEXT_PUBLIC_PRIVY_CLIENT_ID ?? "",
  /** Apple sign-in needs your own Apple OAuth credentials in Privy; off until they are added. */
  privyApple: process.env.NEXT_PUBLIC_PRIVY_APPLE_ENABLED === "true",
  programId: process.env.NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID ?? "",
  /**
   * Add money with a debit card or Apple Pay (Privy's fiat onramp). Mainnet
   * only, and only when NEXT_PUBLIC_CARD_TOPUP_ENABLED is "true": the onramp
   * must be switched on in the Privy dashboard first. Off shows "Coming soon".
   */
  cardTopUp: cluster() === "mainnet-beta" && process.env.NEXT_PUBLIC_CARD_TOPUP_ENABLED === "true",
  /**
   * Stake SOL as JupSOL (D50): a Jupiter swap in the user's own wallet. On
   * unless NEXT_PUBLIC_STAKE_SOL_ENABLED is "false"; off shows "Coming soon".
   * Staking itself still only works on mainnet (Jupiter has no devnet).
   */
  stakeSol: process.env.NEXT_PUBLIC_STAKE_SOL_ENABLED !== "false",
  /**
   * Parts of the app that aren't built or aren't signed (round 1, 11 Dec
   * 2026). Each is off unless its NEXT_PUBLIC_*_ENABLED is "true"; off means
   * no tile, tab or route, not a "Coming soon" screen. The server-side names
   * (PERPS_ENABLED, ...) in src/server/env.ts switch the same things on for
   * server-rendered pages; see src/server/flags.ts.
   */
  perps: process.env.NEXT_PUBLIC_PERPS_ENABLED === "true",
  stocks: process.env.NEXT_PUBLIC_STOCKS_ENABLED === "true",
  collect: process.env.NEXT_PUBLIC_COLLECT_ENABLED === "true",
  split: process.env.NEXT_PUBLIC_SPLIT_ENABLED === "true",
  /**
   * The practice trading account (16 Dec 2026): real CoinGecko prices, real
   * arithmetic, money that does not exist. Every screen that shows it says so,
   * and when a real exchange is configured the live path takes over.
   */
  demoTrading: process.env.NEXT_PUBLIC_DEMO_TRADING_ENABLED === "true",
  funds: process.env.NEXT_PUBLIC_FUNDS_ENABLED === "true",
  /**
   * The design-only screens in src/lib/concepts.ts — savings, bills, rewards,
   * transfer, ETFs, spot and the card's details. None has an integration
   * behind it, so off is the honest default and off means no route at all.
   */
  concepts: process.env.NEXT_PUBLIC_CONCEPTS_ENABLED === "true",
  /**
   * Save & Win (strategy paper, 13 Dec 2026, part III): a prize-linked savings
   * programme. The paper's own launch gate says that until the legal status is
   * settled we may show "a clearly labeled no-money prototype only", so the
   * screens model the economics and move nothing. Off unless
   * NEXT_PUBLIC_SAVE_WIN_ENABLED is "true".
   */
  saveWin: process.env.NEXT_PUBLIC_SAVE_WIN_ENABLED === "true",

  /**
   * Cash accounts (15 Dec 2026): holding USD, GBP, EUR or CAD the way a
   * person expects a bank to. Splashz cannot do this and will not pretend
   * to - it needs a licensed banking partner and a licence of our own, and
   * neither exists. What ships is the concept, with live numbers: what the
   * wallet is actually worth in each currency right now, so the shape of
   * the thing is real even though the rails are not. Off unless
   * NEXT_PUBLIC_FIAT_ENABLED is "true", and refused outright on mainnet.
   */
  fiat: process.env.NEXT_PUBLIC_FIAT_ENABLED === "true",
} as const;

/** The flags above that gate a whole part of the app. */
export type FeatureFlag = "perps" | "stocks" | "collect" | "split" | "funds" | "concepts" | "saveWin" | "fiat" | "demoTrading";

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
