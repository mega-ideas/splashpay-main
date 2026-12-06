import { listDeposits, scanDeposits } from "@/server/deposits";
import { handle, json } from "@/server/http";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { ADDRESS_RE } from "@/server/wallet-auth";
import { CHECK_WINDOW_MS } from "@/lib/deposits/status";
import { SCREENING_SOURCE } from "@/lib/screening";

// Recent deposits to a wallet and whether Splash can use them yet. Looks for
// new ones first (throttled). Public on-chain data, shown as the last 4
// characters of the sender only.

export async function GET(req: Request) {
  try {
    const owner = new URL(req.url).searchParams.get("owner") ?? "";
    if (!ADDRESS_RE.test(owner)) return json({ error: "Bad address." }, { status: 400 });
    rateLimit("read", `deposits:${clientKey(req)}:${owner}`);
    let scanError: string | null = null;
    try {
      await Promise.race([
        scanDeposits(owner),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 8_000)),
      ]);
    } catch {
      scanError = "Couldn't reach Solana to look for new deposits. Showing what we've seen so far.";
    }
    return json({ items: await listDeposits(owner), scanError, checkWindowMs: CHECK_WINDOW_MS, screening: SCREENING_SOURCE });
  } catch (e) {
    return handle(e);
  }
}
