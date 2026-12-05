import { z } from "zod";
import { claimHandle } from "@/server/send";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";

const Body = z.object({ handle: z.string().min(1).max(40) });

// Claim or change your @handle. Needs the wallet proof header.
export async function POST(req: Request) {
  try {
    const wallet = requireWallet(req);
    const body = Body.parse(await req.json());
    return json({ wallet, handle: await claimHandle(wallet, body.handle) });
  } catch (e) {
    return handle(e);
  }
}
