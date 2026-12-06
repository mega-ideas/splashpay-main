import { z } from "zod";
import { createCheckout } from "@/server/orders";
import { handle, json } from "@/server/http";

const Body = z.object({
  shop: z.string().regex(/^[a-z0-9-]{1,32}$/),
  // A table number or code, or "takeaway".
  table: z.string().regex(/^[A-Za-z0-9-]{1,8}$/),
  payer: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  items: z.array(z.object({ id: z.string().min(1).max(64), qty: z.number().int() })).min(1).max(30),
  /** USDC is swapped to MYRC by Jupiter; MYRC goes straight to the shop. */
  payWith: z.enum(["USDC", "MYRC"]).default("USDC"),
});

export async function POST(req: Request) {
  try {
    const body = Body.parse(await req.json());
    const checkout = await createCheckout({
      shopSlug: body.shop,
      table: body.table,
      payer: body.payer,
      payWith: body.payWith,
      items: body.items.map((i) => ({ itemId: i.id, qty: i.qty })),
    });
    return json(checkout, { status: 201 });
  } catch (e) {
    return handle(e);
  }
}
