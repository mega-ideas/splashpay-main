import { address } from "@solana/kit";
import { withRpc } from "@/server/solana";
import { getFx } from "@/server/coingecko";
import { handle, json } from "@/server/http";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { publicConfig } from "@/lib/config";
import { tokensFor, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from "@/lib/solana/tokens";
import { senToMyrcBase, usdBaseToSen } from "@/lib/money";

// Balances of allowlisted tokens for an address, valued in RM with CoinGecko.
// Read-only and public data; anything off the allowlist is left out (spec 2).

export async function GET(req: Request) {
  try {
    const owner = new URL(req.url).searchParams.get("owner") ?? "";
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(owner)) return json({ error: "Bad address." }, { status: 400 });
    rateLimit("read", `balances:${clientKey(req)}:${owner}`);
    const tokens = tokensFor(publicConfig.cluster);
    const byMint = new Map<string, bigint>();

    for (const programId of [TOKEN_PROGRAM, TOKEN_2022_PROGRAM]) {
      const res = await withRpc((rpc) =>
        rpc
          .getTokenAccountsByOwner(address(owner), { programId: address(programId) }, { encoding: "jsonParsed", commitment: "confirmed" })
          .send(),
      );
      for (const acct of res.value) {
        const info = (acct.account.data as { parsed?: { info?: { mint?: string; tokenAmount?: { amount?: string } } } }).parsed?.info;
        if (!info?.mint || !info.tokenAmount?.amount) continue;
        byMint.set(info.mint, (byMint.get(info.mint) ?? 0n) + BigInt(info.tokenAmount.amount));
      }
    }

    let fx: Awaited<ReturnType<typeof getFx>> | null = null;
    try {
      fx = await getFx();
    } catch {
      fx = null;
    }

    let totalSen = 0n;
    const rows = tokens.map((t) => {
      const base = byMint.get(t.mint) ?? 0n;
      let sen: bigint | null = null;
      if (t.peg === "MYR") sen = base / (senToMyrcBase(1, t.decimals) || 1n);
      else if (fx) sen = usdBaseToSen(base, t.symbol === "USDT" ? fx.myrPerUsdt : fx.myrPerUsdc, t.decimals);
      if (sen !== null) totalSen += sen;
      return { symbol: t.symbol, mint: t.mint, decimals: t.decimals, name: t.name, base: base.toString(), sen: sen?.toString() ?? null };
    });

    return json({
      owner,
      tokens: rows,
      totalSen: totalSen.toString(),
      myrPerUsdc: fx?.myrPerUsdc.toString() ?? null,
      priceAsOf: fx?.asOf.toISOString() ?? null,
      priceStale: fx?.stale ?? true,
      source: "CoinGecko",
    });
  } catch (e) {
    return handle(e);
  }
}
