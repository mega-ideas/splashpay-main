import { z } from "zod";
import { createCheckout } from "@/server/orders";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";
import { ApiError } from "@/server/errors";
import { rateLimit } from "@/server/rate-limit";

const Body = z.object({
  shop: z.string().regex(/^[a-z0-9-]{1,32}$/),
  // A table number or code, or "takeaway".
  table: z.string().regex(/^[A-Za-z0-9-]{1,8}$/),
  payer: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  items: z.array(z.object({ id: z.string().min(1).max(64), qty: z.number().int() })).min(1).max(30),
  /**
   * The mint to pay with. USDC is swapped to MYRC by Jupiter and MYRC goes
   * straight to the shop; any other token the payer holds is sold for the
   * shop's settlement token on the way. Accepted as a mint rather than a
   * symbol because two tokens can share a symbol, and the server re-checks
   * that the wallet holds it and that the token checks allow spending it.
   */
  payWith: z.union([z.enum(["USDC", "MYRC"]), z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)]).optional(),
  /**
   * Make a payment QR instead: the order is opened to any wallet and no
   * transaction is built here. The caller still proves their wallet, because
   * the order is held against their daily cap.
   */
  openPayer: z.boolean().default(false),
});

// Creating an order reserves an order number on the shop's on-chain ledger
// and counts toward the payer's daily limit, so the caller must prove it's
// the paying wallet (x-wallet-proof), and calls are rate limited per wallet.
export async function POST(req: Request) {
  try {
    const body = Body.parse(await req.json());
    const wallet = requireWallet(req);
    if (wallet !== body.payer) throw new ApiError(403, "You can only pay from your own wallet.");
    rateLimit("order", wallet);
    const checkout = await createCheckout({
      shopSlug: body.shop,
      table: body.table,
      payer: body.payer,
      payWith: body.payWith,
      openPayer: body.openPayer,
      items: body.items.map((i) => ({ itemId: i.id, qty: i.qty })),
    });
    return json(checkout, { status: 201 });
  } catch (e) {
    return handle(e);
  }
}
