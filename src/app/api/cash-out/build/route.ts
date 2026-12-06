import { z } from "zod";
import { buildCashOut } from "@/server/cashout";
import { handle, json } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { requireWallet } from "@/server/wallet-auth";

const Body = z.object({
  exchange: z.enum(["hata", "blox"]),
  symbol: z.enum(["USDC", "USDT", "MYRC"]),
  amountSen: z.string().regex(/^\d{1,9}$/),
});

export async function POST(req: Request) {
  try {
    const wallet = requireWallet(req);
    rateLimit("build", wallet);
    const b = Body.parse(await req.json());
    return json(await buildCashOut(wallet, { exchange: b.exchange, symbol: b.symbol, amountSen: BigInt(b.amountSen) }));
  } catch (e) {
    return handle(e);
  }
}
