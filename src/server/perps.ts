import "server-only";
import { rpcUrls } from "@/server/solana";
import { getMarketList } from "@/server/market";
import { publicConfig } from "@/lib/config";
import {
  MIN_CUSTODY_BYTES,
  PERPS_PROGRAM,
  PERP_MARKETS,
  decodeCustody,
  marketFrom,
  type PerpMarket,
  type PerpsResponse,
} from "@/lib/perps";
import type { Vs } from "@/lib/market";

// Jupiter Perps market data. On-chain state comes from the Perpetuals
// program's Custody accounts (Jupiter publishes no Perps HTTP API); prices come
// from the same CoinGecko list the rest of the app reads, so Market and
// Perpetual never disagree about what a coin costs.
//
// Display only. Nothing here signs, quotes or moves anything.

/** The chain read is cached for a minute: the pool updates hourly fees, not ticks. */
const TTL_MS = 60_000;

/** Jupiter Perps only exists on mainnet. */
const MAINNET = "https://api.mainnet-beta.solana.com";

/**
 * Where to read the custody accounts.
 *
 * Always mainnet, whatever cluster the app itself is on. These are public
 * market figures about the real market, not anything of the user's: on a
 * devnet build the wallet stays on devnet and this one read still tells the
 * truth, instead of showing an empty screen because a devnet RPC has never
 * heard of the Perpetuals program. On mainnet it uses the configured RPCs
 * (Helius, then the fallback) and keeps the public endpoint last.
 */
function readUrls(): string[] {
  const configured = publicConfig.cluster === "mainnet-beta" ? rpcUrls() : [];
  return [...configured, MAINNET];
}

/** One entry of getMultipleAccounts' result, base64-encoded. */
type RpcAccount = { owner: string; data: [string, string] } | null;

interface Cached {
  at: number;
  markets: Map<string, Omit<PerpMarket, "price" | "change24h" | "image">>;
}

let cache: Cached | null = null;

/**
 * Read the three custody accounts in one call and decode them.
 *
 * A custody that is missing, owned by another program, or too short to hold
 * the fields we read is skipped rather than guessed at: a market with no
 * on-chain state is better left out than shown with zeros that look like real
 * open interest.
 */
async function readChain(): Promise<Cached["markets"]> {
  const body = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "getMultipleAccounts",
    params: [PERP_MARKETS.map((m) => m.custody), { encoding: "base64", commitment: "confirmed" }],
  });
  let value: RpcAccount[] | null = null;
  let last: unknown;
  for (const url of readUrls()) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      if (!res.ok) {
        last = new Error(`RPC ${res.status}`);
        continue;
      }
      const j = (await res.json()) as { result?: { value: RpcAccount[] }; error?: { message?: string } };
      if (j.error || !j.result) {
        last = new Error(j.error?.message ?? "RPC error");
        continue;
      }
      value = j.result.value;
      break;
    } catch (e) {
      last = e;
    }
  }
  // URLs carry API keys, so an error never repeats one back.
  if (!value) throw new Error(last instanceof Error ? `Perps RPC failed: ${last.message.replace(/https?:\/\/\S+/g, "[rpc]")}` : "Perps RPC failed");

  const accounts = value;
  const out: Cached["markets"] = new Map();
  PERP_MARKETS.forEach((m, i) => {
    const acc = accounts[i];
    if (!acc || acc.owner !== PERPS_PROGRAM) return;
    const bytes = Buffer.from(acc.data[0], "base64");
    if (bytes.length < MIN_CUSTODY_BYTES) return;
    try {
      out.set(m.symbol, marketFrom(m, decodeCustody(bytes)));
    } catch {
      // A layout we don't recognise: leave the market out.
    }
  });
  return out;
}

/**
 * Jupiter Perps markets: on-chain open interest, utilisation and borrow rate,
 * with CoinGecko's price beside them.
 *
 * The chain read keeps its last good answer. An RPC wobble should dim the
 * figures, not empty the screen, and `stale` says which it is so the screen can
 * tell the truth about how old the numbers are.
 */
export async function getPerps(vs: Vs): Promise<PerpsResponse> {
  let chain = cache;
  let stale = false;
  if (!chain || Date.now() - chain.at > TTL_MS) {
    try {
      chain = { at: Date.now(), markets: await readChain() };
      cache = chain;
    } catch {
      stale = Boolean(chain);
      if (!chain) throw new Error("Jupiter Perps data is unavailable right now.");
    }
  }

  // Prices ride on the list the Market tab already asked for, so Perpetual
  // costs no extra CoinGecko call and can never quote a different price.
  let prices = new Map<string, { price: number | null; change24h: number | null; image: string | null }>();
  let priceAsOf: string | null = null;
  try {
    const list = await getMarketList("top", vs);
    priceAsOf = list.asOf;
    for (const r of list.rows) prices.set(r.id, { price: r.price, change24h: r.change24h, image: r.image });
  } catch {
    prices = new Map();
  }

  const markets: PerpMarket[] = [];
  for (const m of PERP_MARKETS) {
    const onChain = chain.markets.get(m.symbol);
    if (!onChain) continue;
    const p = prices.get(m.coinId);
    markets.push({ ...onChain, price: p?.price ?? null, change24h: p?.change24h ?? null, image: p?.image ?? null });
  }

  return {
    markets,
    vs,
    asOf: priceAsOf ?? new Date(chain.at).toISOString(),
    stale,
  };
}

/** Test seam: forget the chain cache. */
export function resetPerpsCache(): void {
  cache = null;
}
