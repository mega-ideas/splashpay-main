import { z } from "zod";
import { listAccounts, saveAccount } from "@/server/cashout";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";

// My saved exchange deposit addresses. Wallet proof required: a deposit
// address and memo can identify someone's exchange account.

export async function GET(req: Request) {
  try {
    const wallet = requireWallet(req);
    return json({ items: await listAccounts(wallet) });
  } catch (e) {
    return handle(e);
  }
}

const Body = z.object({
  exchange: z.enum(["hata", "blox"]),
  address: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  memo: z.string().max(64).nullable().optional(),
  /** The user ticked "I checked every character" for an address that looks like one they use. */
  acknowledged: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    // Where money gets paid out: a proof signed in the last 10 minutes.
    const wallet = requireWallet(req, { fresh: true });
    const b = Body.parse(await req.json());
    return json({ account: await saveAccount(wallet, b) }, { status: 201 });
  } catch (e) {
    return handle(e);
  }
}
