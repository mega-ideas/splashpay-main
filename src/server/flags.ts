import "server-only";
import { publicConfig, type FeatureFlag } from "@/lib/config";
import { serverEnv } from "@/server/env";

// Feature flags for parts of the app that aren't built or aren't signed
// (round 1, 11 Dec 2026): perpetuals, tokenized stocks, collectibles,
// Shariah funds. `split` is no longer one of them - splitting a table's bill
// was built on 15 Dec 2026 (D53) and its flag now switches a real flow on,
// not a placeholder. A part is on when either its server flag
// (PERPS_ENABLED=true) or its public flag (NEXT_PUBLIC_PERPS_ENABLED=true) is
// set. Server pages gate routes and pass the answer down as props, so the nav
// and the route always agree; client-only code reads publicConfig.

const SERVER_KEY = {
  perps: "PERPS_ENABLED",
  stocks: "STOCKS_ENABLED",
  collect: "COLLECT_ENABLED",
  split: "SPLIT_ENABLED",
  funds: "FUNDS_ENABLED",
  concepts: "CONCEPTS_ENABLED",
  saveWin: "SAVE_WIN_ENABLED",
  fiat: "FIAT_ENABLED",
  demoTrading: "DEMO_TRADING_ENABLED",
} as const satisfies Record<FeatureFlag, string>;

function isTrue(v: string | undefined): boolean {
  return v?.trim().toLowerCase() === "true";
}

/** True when the part is switched on by its server or public flag. */
export function featureOn(flag: FeatureFlag): boolean {
  return isTrue(serverEnv()[SERVER_KEY[flag]]) || publicConfig[flag];
}

/** Zeke's allowance (D41): design only unless ZEKE_ALLOWANCE_ENABLED=true. */
export function zekeAllowanceOn(): boolean {
  return isTrue(serverEnv().ZEKE_ALLOWANCE_ENABLED);
}

/**
 * Cash accounts, which exist only as a concept and only off mainnet.
 *
 * The flag alone is not enough: holding someone's pounds is a licensed
 * activity, so this is refused on mainnet whatever the environment says.
 * A flag is a thing someone can set by mistake; the network check is not.
 */
export function fiatConceptOn(): boolean {
  return publicConfig.cluster !== "mainnet-beta" && featureOn("fiat");
}
