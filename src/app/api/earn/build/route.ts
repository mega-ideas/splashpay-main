import { z } from "zod";
import { buildEarn } from "@/server/lend";
import { handle, json } from "@/server/http";

const Body = z.object({
  kind: z.enum(["deposit", "withdraw"]),
  owner: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  amountBase: z.union([z.literal("max"), z.string().regex(/^\d{1,15}$/)]),
});

// Jupiter Lend deposit / withdraw, checked and simulated. The user signs it.
export async function POST(req: Request) {
  try {
    const b = Body.parse(await req.json());
    return json(await buildEarn({ kind: b.kind, owner: b.owner, amountBase: b.amountBase === "max" ? "max" : BigInt(b.amountBase) }));
  } catch (e) {
    return handle(e);
  }
}
