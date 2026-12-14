import { z } from "zod";
import { buildOpenPayment, CheckoutError, type OpenPaymentRefusal } from "@/server/orders";
import { clientKey, rateLimit } from "@/server/rate-limit";

// Solana Pay transaction request for one order, so a payment QR can be paid
// by a wallet this server has never met: Phantom on someone else's phone, or
// a desktop wallet at the counter.
//
// The wallet does the talking. GET tells it whose bill this is; POST hands it
// the transaction, built for the account it names. What comes back is the
// same transaction the app builds for an on-phone payment - the signed intent,
// the program's `pay`, the memo - so the order settles through the ledger
// exactly once either way. The server signs the intent; it never signs the
// transaction, and the scanning wallet pays from its own account.
//
// Spec: https://docs.solanapay.com (transaction request).

const Body = z.object({ account: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/) });

const ORDER_ID = /^ord_[a-z0-9]{1,40}$/;

/** Wallets fetch this cross-origin, so every answer carries CORS. */
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
} as const;

function say(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS },
  });
}

/**
 * What a wallet shows when it can't pay. The spec reads a `message` field on
 * any 4xx/5xx and displays at least its first 80 characters, so these are
 * written short and for the person holding the phone, not for a log.
 */
const REFUSAL: Record<OpenPaymentRefusal, { status: number; message: string }> = {
  "not-found": { status: 404, message: "That order no longer exists." },
  "not-open": { status: 400, message: "This order is being paid on the customer's phone, not by QR." },
  "already-paid": { status: 409, message: "This bill is already paid." },
  expired: { status: 410, message: "This QR has expired. Ask for a new one." },
  "needs-swap": { status: 409, message: "This bill needs a swap, so it has to be paid in the Splashz app." },
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function GET(req: Request, ctx: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await ctx.params;
  if (!ORDER_ID.test(orderId)) return say({ message: "Order not found." }, 404);
  // The icon has to be an absolute URL the WALLET can fetch, on whatever host
  // the QR was made for - a tunnel today, a real domain later.
  //
  // req.url is no good here: behind a proxy it carries the origin server's own
  // URL, so through a tunnel it reads https://localhost:3000 and the wallet
  // fetches a host that doesn't exist. The forwarded headers carry the public
  // one. They come from the proxy and could be spoofed by a direct caller, but
  // the worst that buys anyone is a wrong icon on their own screen - nothing
  // here reads them to decide what gets paid.
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const origin = host ? `${proto}://${host}` : new URL(req.url).origin;
  const icon = new URL("/brand/splashz-swirl.webp", origin).toString();
  // Deliberately flat: the label is the same for every order, so this answers
  // without a database read and gives a scanner nothing to enumerate.
  return say({ label: "Splashz", icon });
}

export async function POST(req: Request, ctx: { params: Promise<{ orderId: string }> }) {
  try {
    const { orderId } = await ctx.params;
    if (!ORDER_ID.test(orderId)) return say({ message: "Order not found." }, 404);
    rateLimit("verify", `${clientKey(req)}:${orderId}`);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return say({ message: "Send the wallet account to pay from." }, 400);

    const built = await buildOpenPayment(orderId, parsed.data.account);
    if (!built.ok) {
      const r = REFUSAL[built.reason];
      return say({ message: r.message }, r.status);
    }

    const { transaction, shop, order } = built.value;
    return say({
      transaction: transaction.wire,
      // Wallets show this above the approve button.
      message: `${shop.name} · order #${order.orderSeq} · ${(order.totalMyrSen / 100).toFixed(2)} MYR`,
    });
  } catch (e) {
    // A CheckoutError already says something true and short, e.g. that
    // payments aren't switched on here yet. Pass it through rather than
    // telling the person to try again in a minute for something a minute
    // won't fix.
    if (e instanceof CheckoutError) return say({ message: e.message }, e.status);
    console.error("[solana-pay]", e instanceof Error ? e.message : "unknown error");
    return say({ message: "Couldn't build that payment. Try again in a minute." }, 500);
  }
}
