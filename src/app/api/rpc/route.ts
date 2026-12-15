import { rawRpc } from "@/server/solana";
import { handle, sameSiteBrowserRequest } from "@/server/http";
import { clientKey, rateLimit } from "@/server/rate-limit";

// The browser's RPC. Keeps the Helius key on the server and only forwards the
// methods the app needs; everything else is refused.

const ALLOWED = new Set([
  "getAccountInfo",
  "getBalance",
  "getLatestBlockhash",
  "getMultipleAccounts",
  "getSignatureStatuses",
  "getTokenAccountBalance",
  "getTokenAccountsByOwner",
  "getMinimumBalanceForRentExemption",
  "getFeeForMessage",
  "isBlockhashValid",
  "simulateTransaction",
  "sendTransaction",
  "getSlot",
  "getEpochInfo",
  "getRecentPrioritizationFees",
]);

const MAX_BODY = 64 * 1024;

export async function POST(req: Request) {
  // Browsers only: another site's page can't use our Helius quota. The host
  // comparison lives in sameSiteBrowserRequest, which explains why comparing
  // whole origins cannot work behind a proxy that terminates TLS.
  if (!sameSiteBrowserRequest(req)) return Response.json({ error: "Cross-site requests aren't allowed" }, { status: 403 });
  try {
    rateLimit("rpc", clientKey(req));
  } catch (e) {
    return handle(e);
  }
  const text = await req.text();
  if (text.length > MAX_BODY) return Response.json({ error: "Request too large" }, { status: 413 });
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return Response.json({ error: "Bad JSON" }, { status: 400 });
  }
  const calls = Array.isArray(parsed) ? parsed : [parsed];
  if (calls.length > 5) return Response.json({ error: "Batch too large" }, { status: 413 });
  for (const c of calls) {
    const method = (c as { method?: unknown })?.method;
    if (typeof method !== "string" || !ALLOWED.has(method)) {
      return Response.json({ error: `Method not allowed: ${String(method)}` }, { status: 403 });
    }
  }
  return rawRpc(text);
}
