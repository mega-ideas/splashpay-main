import { getOrder, toView } from "@/server/orders";
import { handle, json } from "@/server/http";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const found = await getOrder(id);
    if (!found) return json({ error: "Order not found." }, { status: 404 });
    return json(toView(found.order, found.shop));
  } catch (e) {
    return handle(e);
  }
}
