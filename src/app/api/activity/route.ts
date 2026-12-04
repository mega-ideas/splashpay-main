import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { orders, shops } from "@/server/db/schema";
import { toView } from "@/server/orders";
import { handle, json } from "@/server/http";

// The customer's recent café payments (Home activity list). Paid orders only.

export async function GET(req: Request) {
  try {
    const owner = new URL(req.url).searchParams.get("owner") ?? "";
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(owner)) return json({ error: "Bad address." }, { status: 400 });
    const db = await getDb();
    const rows = await db
      .select()
      .from(orders)
      .innerJoin(shops, eq(orders.shopId, shops.id))
      .where(and(eq(orders.payer, owner), eq(orders.status, "paid")))
      .orderBy(desc(orders.paidAt))
      .limit(10);
    return json({ items: rows.map((r) => toView(r.orders, r.shops)) });
  } catch (e) {
    return handle(e);
  }
}
