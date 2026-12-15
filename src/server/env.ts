import "server-only";
import { z } from "zod";

// Server secrets are read here and nowhere else. Values are never logged;
// errors name the variable, never its contents.

const schema = z.object({
  HELIUS_RPC_URL: z.string().url().optional().or(z.literal("")),
  FALLBACK_RPC_URL: z.string().url().optional().or(z.literal("")),
  HELIUS_WEBHOOK_SECRET: z.string().optional(),
  SPLASH_INTENT_SIGNER_SECRET: z.string().optional(),
  COINGECKO_API_PLAN: z.enum(["demo", "pro"]).default("demo"),
  COINGECKO_API_KEY: z.string().optional(),
  JUPITER_API_KEY: z.string().optional(),
  // Buying and selling through a regulated exchange (16 Dec 2026). All three
  // have to be present before any call is made; the base URL is configuration
  // because writing an unchecked one here would be a guess the user pays for.
  EXCHANGE_API_BASE: z.string().optional(),
  EXCHANGE_API_KEY: z.string().optional(),
  EXCHANGE_API_SECRET: z.string().optional(),
  /** What the screen calls the venue, e.g. a partner exchange's own name. */
  EXCHANGE_VENUE: z.string().optional(),
  DATABASE_URL: z.string().optional(),
  PRIVY_APP_SECRET: z.string().optional(),
  // Zeke (draft-only assistant). Keys only ever go into provider fetch headers.
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  // Flags: "true" / "false"; empty means the default (spec section 8).
  ZEKE_ENABLED: z.string().optional(),
  VOICE_ENABLED: z.string().optional(),
  ZEKE_ALLOWANCE_ENABLED: z.string().optional(),
  // Parts of the app that aren't built or aren't signed (round 1). Off by
  // default: no tile, tab or route. "true" turns one on for server-rendered
  // pages; the matching NEXT_PUBLIC_*_ENABLED does the same in the browser
  // (src/lib/config.ts, src/server/flags.ts).
  PERPS_ENABLED: z.string().optional(),
  STOCKS_ENABLED: z.string().optional(),
  COLLECT_ENABLED: z.string().optional(),
  SPLIT_ENABLED: z.string().optional(),
  FUNDS_ENABLED: z.string().optional(),
  CONCEPTS_ENABLED: z.string().optional(),
  SAVE_WIN_ENABLED: z.string().optional(),
  FIAT_ENABLED: z.string().optional(),
  DEMO_TRADING_ENABLED: z.string().optional(),
  // Market's Shariah status: the SC Shariah Advisory Council's published
  // rulings (src/lib/coin-listings.ts). On unless "false"; Splash never rates
  // coins itself. "false" is a kill switch that hides every Shariah label.
  SHARIAH_SCREENING_ENABLED: z.string().optional(),
  // Admin area. Public Solana addresses (comma-separated) allowed to approve
  // shops; empty means nobody. Addresses aren't secrets, but keep real ones
  // out of git. ADMIN_HOST serves /admin (default admin.splashz.xyz).
  ADMIN_WALLETS: z.string().optional(),
  ADMIN_HOST: z.string().optional(),
  // Fee sponsorship (NEXT_PUBLIC_FEES_SPONSORED=true). A public address you
  // own holding a little SOL: the server's test run uses it as the fee payer,
  // so a user with no SOL still gets an honest test run. No key, never signs.
  SPONSOR_SIM_FEE_PAYER: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/).optional().or(z.literal("")),
  // Priority fee in micro-lamports per compute unit, mainnet only (default 20000).
  PRIORITY_FEE_MICROLAMPORTS: z.string().regex(/^\d{1,7}$/).optional().or(z.literal("")),
});

let cached: z.infer<typeof schema> | null = null;

export function serverEnv() {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      const names = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
      throw new Error(`Invalid server environment: ${names}`);
    }
    cached = parsed.data;
  }
  return cached;
}

export class MissingEnvError extends Error {
  constructor(readonly variable: string) {
    super(`${variable} is not set on this server.`);
  }
}

export function requireEnv<K extends keyof ReturnType<typeof serverEnv>>(key: K): NonNullable<ReturnType<typeof serverEnv>[K]> {
  const v = serverEnv()[key];
  if (v === undefined || v === null || v === "") throw new MissingEnvError(String(key));
  return v as NonNullable<ReturnType<typeof serverEnv>[K]>;
}
