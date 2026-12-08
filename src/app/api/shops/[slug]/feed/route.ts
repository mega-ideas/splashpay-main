import { eq } from "drizzle-orm";
import { shopFeed, type OrderView } from "@/server/orders";
import { onOrderEvent } from "@/server/feed";
import { canSeeFeed, feedProofFrom } from "@/server/feed-auth";
import { getDb } from "@/server/db";
import { shops } from "@/server/db/schema";
import { publicConfig } from "@/lib/config";
import { handle, json } from "@/server/http";

// Café orders and takings (spec 5.2). Server-sent events: a snapshot, then
// each newly paid order. Pushes instantly on the same instance and polls the
// database every 2 s otherwise. The client falls back to polling every 3 s.

export const dynamic = "force-dynamic";

/** Start of "today" in Malaysia (UTC+8, no DST). */
function startOfMytDay(now = new Date()): Date {
  const myt = new Date(now.getTime() + 8 * 3600_000);
  myt.setUTCHours(0, 0, 0, 0);
  return new Date(myt.getTime() - 8 * 3600_000);
}

function takings(orders: OrderView[]) {
  const since = startOfMytDay().getTime();
  const today = orders.filter((o) => o.paidAt && Date.parse(o.paidAt) >= since);
  const byMint: Record<string, string> = {};
  let totalSen = 0;
  for (const o of today) {
    totalSen += o.totalSen;
    byMint[o.settleMint] = (BigInt(byMint[o.settleMint] ?? "0") + BigInt(o.settleAmountBase)).toString();
  }
  return { count: today.length, totalSen, byMint };
}

export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await ctx.params;
    // Who's asking comes first: nothing is reconciled or fetched for a stranger.
    const db = await getDb();
    const [found] = await db
      .select({ slug: shops.slug, isDemo: shops.isDemo, walletAddress: shops.walletAddress })
      .from(shops)
      .where(eq(shops.slug, slug));
    if (!found) return json({ error: "Shop not found." }, { status: 404 });
    if (!canSeeFeed(found, feedProofFrom(req), publicConfig.judgeMode)) {
      return json({ error: "Only the shop's owner can see its orders." }, { status: 401 });
    }

    const first = await shopFeed(slug);
    if (!first) return json({ error: "Shop not found." }, { status: 404 });
    const { shop } = first;
    const url = new URL(req.url);

    const snapshot = { shop: { slug: shop.slug, name: shop.name, isDemo: shop.isDemo }, orders: first.orders, takings: takings(first.orders) };
    if (url.searchParams.get("mode") === "poll") return json(snapshot);

    const encoder = new TextEncoder();
    let closed = false;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const send = (event: string, data: unknown) => {
          if (closed) return;
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        };
        const seen = new Set(first.orders.map((o) => o.id));
        const served = new Set(first.orders.filter((o) => o.servedAt).map((o) => o.id));
        send("snapshot", snapshot);

        const push = (o: OrderView) => {
          if (seen.has(o.id)) return;
          seen.add(o.id);
          if (o.servedAt) served.add(o.id);
          send("paid", o);
        };
        // An order marked served (on this or another device).
        const pushServed = (o: OrderView) => {
          if (!o.servedAt || served.has(o.id) || !seen.has(o.id)) return;
          served.add(o.id);
          send("served", { id: o.id, servedAt: o.servedAt });
        };
        const off = onOrderEvent(slug, push);
        const poll = setInterval(async () => {
          try {
            const next = await shopFeed(slug);
            next?.orders.forEach(push);
            next?.orders.forEach(pushServed);
            send("ping", { t: Date.now() });
          } catch {
            /* keep the stream; the next poll may succeed */
          }
        }, 2_000);
        // Serverless functions have a time limit; the client reconnects.
        const stop = setTimeout(() => close(), 55_000);
        const close = () => {
          if (closed) return;
          closed = true;
          off();
          clearInterval(poll);
          clearTimeout(stop);
          try {
            controller.close();
          } catch {
            /* already closed */
          }
        };
        req.signal.addEventListener("abort", close);
      },
    });

    return new Response(stream, {
      headers: { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" },
    });
  } catch (e) {
    return handle(e);
  }
}
