import { z } from "zod";
import { createSplit } from "@/server/orders";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";
import { ApiError } from "@/server/errors";
import { rateLimit } from "@/server/rate-limit";
import { featureOn } from "@/server/flags";
import { MAX_SPLIT_WAYS, MIN_SPLIT_WAYS } from "@/lib/orders/split";

const Body = z.object({
  shop: z.string().regex(/^[a-z0-9-]{1,32}$/),
  table: z.string().regex(/^[A-Za-z0-9-]{1,8}$/),
  payer: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  items: z.array(z.object({ id: z.string().min(1).max(64), qty: z.number().int() })).min(1).max(30),
  ways: z.number().int().min(MIN_SPLIT_WAYS).max(MAX_SPLIT_WAYS),
});

/**
 * Split one table's bill into shares, each payable by its own wallet (D53).
 *
 * Every share is an ordinary open order, so this reserves one order number
 * per share on the shop's on-chain ledger. The caller proves the wallet that
 * is asking, and the `order` allowance is charged once per share rather than
 * once per call: a four-way split really is four orders.
 */
export async function POST(req: Request) {
  try {
    if (!featureOn("split")) throw new ApiError(404, "Splitting a bill isn't switched on here yet.");
    const body = Body.parse(await req.json());
    const wallet = requireWallet(req);
    if (wallet !== body.payer) throw new ApiError(403, "You can only open a split from your own wallet.");
    for (let i = 0; i < body.ways; i++) rateLimit("order", wallet);
    const split = await createSplit({
      shopSlug: body.shop,
      table: body.table,
      payer: body.payer,
      ways: body.ways,
      items: body.items.map((i) => ({ itemId: i.id, qty: i.qty })),
    });
    return json(split, { status: 201 });
  } catch (e) {
    return handle(e);
  }
}
