import { earnAvg30dBps, earnEarnings, earnPosition, earnVault } from "@/server/lend";
import { handle, json } from "@/server/http";
import { ADDRESS_RE } from "@/server/wallet-auth";
import { publicConfig } from "@/lib/config";

// Earn overview: Jupiter Lend USDC rate (live, mainnet), the 30-day average
// (DeFiLlama) and, on mainnet with ?owner=, that wallet's position.
// In devnet judge mode the rates still show; deposits are mainnet only.
export async function GET(req: Request) {
  try {
    const owner = new URL(req.url).searchParams.get("owner");
    if (owner && !ADDRESS_RE.test(owner)) return json({ error: "Bad address." }, { status: 400 });
    const available = publicConfig.cluster === "mainnet-beta";
    const [vault, avg30dBps] = await Promise.all([earnVault(), earnAvg30dBps()]);
    const position = available && owner ? await earnPosition(owner) : null;
    const earnedBase = available && owner && position && position.sharesBase !== "0" ? await earnEarnings(owner, vault.jlMint) : null;
    return json({
      available,
      reason: available ? null : "Earn runs on mainnet only. Jupiter Lend has no devnet vaults.",
      vault,
      avg30dBps,
      position,
      earnedBase,
      asOf: new Date().toISOString(),
    });
  } catch (e) {
    return handle(e);
  }
}
