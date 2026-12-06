import { z } from "zod";
import { recordEarnDeposit } from "@/server/lend";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";

const Body = z.object({ signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/) });

// After an Earn deposit lands: read it back from Solana and count it toward
// today's limit (nothing else records Earn deposits). Idempotent.
export async function POST(req: Request) {
  try {
    const wallet = requireWallet(req);
    const { signature } = Body.parse(await req.json());
    const r = await recordEarnDeposit(wallet, signature);
    return json(r, { status: r.status === "pending" ? 202 : 200 });
  } catch (e) {
    return handle(e);
  }
}
