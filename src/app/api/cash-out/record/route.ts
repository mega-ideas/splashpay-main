import { z } from "zod";
import { recordCashOut } from "@/server/cashout";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";

const Body = z.object({
  exchange: z.enum(["hata", "blox"]),
  signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/),
  symbol: z.enum(["USDC", "USDT", "MYRC"]),
  amountBase: z.string().regex(/^\d{1,20}$/),
});

export async function POST(req: Request) {
  try {
    const wallet = requireWallet(req);
    const b = Body.parse(await req.json());
    const r = await recordCashOut(wallet, { exchange: b.exchange, signature: b.signature, symbol: b.symbol, amountBase: BigInt(b.amountBase) });
    return json(r, { status: r.status === "pending" ? 202 : 200 });
  } catch (e) {
    return handle(e);
  }
}
