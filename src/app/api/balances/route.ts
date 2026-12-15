import { address } from "@solana/kit";
import { withRpc } from "@/server/solana";
import { getFx } from "@/server/coingecko";
import { handle, json } from "@/server/http";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { publicConfig } from "@/lib/config";
import { tokensFor, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from "@/lib/solana/tokens";
import { senToMyrcBase, usdBaseToSen } from "@/lib/money";
import { describeHeldTokens } from "@/server/held-tokens";

// Balances for an address, valued in RM with CoinGecko. Read-only, public data.
//
// `tokens` is the allowlist, which is what the app itself can pay and settle
// in, and what the headline total counts. `others` is everything else the
// wallet actually holds - bridged assets, tokens someone was paid in - each
// priced and carrying the checks from /api/token-check, so an unknown token
// is visible and judged rather than silently dropped. The total deliberately
// leaves `others` out: a made-up price on an illiquid token would otherwise
// inflate the one number a person trusts most.

export async function GET(req: Request) {
  try {
    const owner = new URL(req.url).searchParams.get("owner") ?? "";
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(owner)) return json({ error: "Bad address." }, { status: 400 });
    rateLimit("read", `balances:${clientKey(req)}:${owner}`);
    const tokens = tokensFor(publicConfig.cluster);
    // Balance and owning program per mint: the program is what lets an
    // arbitrary token be spent later, since the ATA derivation needs it.
    const byMint = new Map<string, { base: bigint; tokenProgram: string }>();

    for (const programId of [TOKEN_PROGRAM, TOKEN_2022_PROGRAM]) {
      const res = await withRpc((rpc) =>
        rpc
          .getTokenAccountsByOwner(address(owner), { programId: address(programId) }, { encoding: "jsonParsed", commitment: "confirmed" })
          .send(),
      );
      for (const acct of res.value) {
        const info = (acct.account.data as { parsed?: { info?: { mint?: string; tokenAmount?: { amount?: string } } } }).parsed?.info;
        if (!info?.mint || !info.tokenAmount?.amount) continue;
        const prev = byMint.get(info.mint);
        byMint.set(info.mint, { base: (prev?.base ?? 0n) + BigInt(info.tokenAmount.amount), tokenProgram: programId });
      }
    }

    let fx: Awaited<ReturnType<typeof getFx>> | null = null;
    try {
      fx = await getFx();
    } catch {
      fx = null;
    }

    // Everything the wallet holds beyond the allowlist, priced and checked.
    // Never fatal: a CoinGecko outage must not empty a person's balance screen.
    const others = await describeHeldTokens(byMint).catch(() => []);

    let totalSen = 0n;
    const rows = tokens.map((t) => {
      const base = byMint.get(t.mint)?.base ?? 0n;
      let sen: bigint | null = null;
      if (t.peg === "MYR") sen = base / (senToMyrcBase(1, t.decimals) || 1n);
      else if (fx) sen = usdBaseToSen(base, t.symbol === "USDT" ? fx.myrPerUsdt : fx.myrPerUsdc, t.decimals);
      if (sen !== null) totalSen += sen;
      return { symbol: t.symbol, mint: t.mint, decimals: t.decimals, name: t.name, base: base.toString(), sen: sen?.toString() ?? null };
    });

    return json({
      owner,
      tokens: rows,
      others,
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
