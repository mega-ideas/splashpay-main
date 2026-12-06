import { z } from "zod";
import { reviewCheckout } from "@/server/orders";
import { handle, json } from "@/server/http";
import { clientKey, rateLimit } from "@/server/rate-limit";

// The "Pay the café" review: the bill in each pay token and the checks.
// Creates no order; POST /api/orders does that once the customer picks.

const Body = z.object({
  shop: z.string().regex(/^[a-z0-9-]{1,32}$/),
  table: z.string().regex(/^[A-Za-z0-9-]{1,8}$/),
  payer: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/).optional(),
  items: z.array(z.object({ id: z.string().min(1).max(64), qty: z.number().int() })).min(1).max(30),
});

export async function POST(req: Request) {
  try {
    const body = Body.parse(await req.json());
    rateLimit("quote", clientKey(req));
    return json(
      await reviewCheckout({
        shopSlug: body.shop,
        table: body.table,
        payer: body.payer,
        items: body.items.map((i) => ({ itemId: i.id, qty: i.qty })),
      }),
    );
  } catch (e) {
    return handle(e);
  }
}
