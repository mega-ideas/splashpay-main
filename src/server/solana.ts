import "server-only";
import { createSolanaRpc, type Rpc, type SolanaRpcApi } from "@solana/kit";
import { serverEnv } from "@/server/env";
import { publicConfig } from "@/lib/config";

// Helius first, a second RPC as fallback (CLAUDE.md stack). URLs carry API
// keys, so they live only on the server; errors never include the URL.

const PUBLIC = publicConfig.cluster === "mainnet-beta" ? "https://api.mainnet-beta.solana.com" : "https://api.devnet.solana.com";

export function rpcUrls(): string[] {
  const env = serverEnv();
  const urls = [env.HELIUS_RPC_URL, env.FALLBACK_RPC_URL].filter((u): u is string => Boolean(u));
  // Devnet works without keys so judges can run it; mainnet needs Helius.
  if (urls.length === 0 && publicConfig.cluster === "devnet") urls.push(PUBLIC);
  return urls;
}

let rpcs: Rpc<SolanaRpcApi>[] | null = null;

function all(): Rpc<SolanaRpcApi>[] {
  if (!rpcs) rpcs = rpcUrls().map((u) => createSolanaRpc(u));
  if (rpcs.length === 0) throw new Error("No RPC configured: set HELIUS_RPC_URL.");
  return rpcs;
}

/** Run `fn` against the primary RPC, then the fallback if the primary errors. */
export async function withRpc<T>(fn: (rpc: Rpc<SolanaRpcApi>) => Promise<T>): Promise<T> {
  let last: unknown;
  for (const rpc of all()) {
    try {
      return await fn(rpc);
    } catch (e) {
      last = e;
    }
  }
  throw last instanceof Error ? new Error(`RPC failed: ${last.message.replace(/https?:\/\/\S+/g, "[rpc]")}`) : new Error("RPC failed");
}

/** Raw JSON-RPC passthrough for /api/rpc, primary then fallback. */
export async function rawRpc(body: string): Promise<Response> {
  const urls = rpcUrls();
  if (urls.length === 0) return new Response(JSON.stringify({ error: "No RPC configured" }), { status: 503 });
  let lastStatus = 502;
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
      });
      if (res.status === 429 || res.status >= 500) {
        lastStatus = res.status;
        continue;
      }
      return new Response(await res.text(), { status: res.status, headers: { "content-type": "application/json" } });
    } catch {
      lastStatus = 504;
    }
  }
  return new Response(JSON.stringify({ error: "RPC unavailable" }), { status: lastStatus });
}
