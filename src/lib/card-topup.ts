import { tokensFor } from "@/lib/solana/tokens";

// Add money with a debit card, Apple Pay or Google Pay (Privy's fiat onramp).
// A licensed card provider runs the payment and its own ID check, and sends
// USDC straight to the person's own wallet: Splashz never sees the card and
// never holds the money. Mainnet only (onramps don't send devnet USDC), and
// off until NEXT_PUBLIC_CARD_TOPUP_ENABLED is "true" on a mainnet deployment.

export const SOLANA_MAINNET_CAIP2 = "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp" as const;
const USDC_MINT = tokensFor("mainnet-beta").find((t) => t.symbol === "USDC")!.mint;

export type CardMethod = "card" | "apple_pay" | "google_pay";
export const CARD_METHOD_LABEL: Record<CardMethod, string> = { card: "Debit card", apple_pay: "Apple Pay", google_pay: "Google Pay" };
const METHOD_HINT = { card: "CREDIT_DEBIT_CARD", apple_pay: "APPLE_PAY", google_pay: "GOOGLE_PAY" } as const;

/** Currencies offered first; the provider may offer others. */
export type TopUpCurrency = "myr" | "usd" | "sgd" | "idr" | "thb" | "php";

/** Whole units, so amounts stay integers. The provider sets its own limits on top. */
export const TOPUP_MIN = 10;
export const TOPUP_MAX = 2_000;
export const TOPUP_PRESETS = [20, 50, 100] as const;

export function cardTopUpEnabled(env: { cluster: string; flag: string | undefined }): boolean {
  return env.cluster === "mainnet-beta" && env.flag === "true";
}

/** A whole-number amount within the limits, or null. */
export function parseTopUpAmount(v: string): number | null {
  const t = v.trim();
  if (!/^[1-9][0-9]{0,6}$/.test(t)) return null;
  const n = Number(t);
  return n >= TOPUP_MIN && n <= TOPUP_MAX ? n : null;
}

const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/**
 * Options for Privy's add-funds flow: USDC on Solana mainnet, to this wallet
 * only. Throws on a bad address or amount, so nothing opens with them.
 */
export function cardTopUpOptions(input: { address: string; method: CardMethod; currency: TopUpCurrency; amount: number }) {
  if (!BASE58_ADDRESS.test(input.address)) throw new Error("Not a Solana address");
  if (parseTopUpAmount(String(input.amount)) === null) throw new Error(`Amount must be ${TOPUP_MIN} to ${TOPUP_MAX}`);
  return {
    destination: { address: input.address, chain: SOLANA_MAINNET_CAIP2, asset: USDC_MINT },
    fiat: {
      source: { assets: [input.currency], defaultAsset: input.currency },
      environment: "production" as const,
      defaultAmount: String(input.amount),
      preferredPaymentMethod: METHOD_HINT[input.method],
    },
  };
}
