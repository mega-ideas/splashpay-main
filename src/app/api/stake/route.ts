import { getStake } from "@/server/stake";
import { handle, json } from "@/server/http";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { ADDRESS_RE } from "@/server/wallet-auth";

// Stake SOL overview: the JupSOL staking rate (DeFiLlama), the stake pool's
// SOL per JupSOL (read from the pool account on Solana), the SOL price in RM
// (CoinGecko) and, on mainnet with ?owner=, that wallet's SOL and JupSOL.
export async function GET(req: Request) {
  try {
    const owner = new URL(req.url).searchParams.get("owner");
    if (owner && !ADDRESS_RE.test(owner)) return json({ error: "Bad address." }, { status: 400 });
    rateLimit("read", `stake:${clientKey(req)}:${owner ?? "-"}`);
    return json(await getStake(owner));
  } catch (e) {
    return handle(e);
  }
}
