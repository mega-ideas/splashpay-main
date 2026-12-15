import { z } from "zod";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { featureOn } from "@/server/flags";
import { getCoinDetail } from "@/server/market";
import { DemoTradeError, demoAccount, demoTrade, holdingValue } from "@/server/demo-trade";
import { exchangeConfig } from "@/server/exchange";
import { UNIT_SCALE } from "@/lib/trade/demo";

/**
 * The practice trading account (16 Dec 2026).
 *
 * Splashz is not a broker, so nothing here reaches an exchange or a chain.
 * This fills against the live CoinGecko price with integer arithmetic and
 * remembers the result, which is enough to show someone what a trade does.
 * Every screen that reads it says plainly that the money is not real.
 *
 * The price is fetched by the server, never taken from the request. A
 * practice account that lets the browser name its own fill price teaches
 * nothing: it is a form with a number in it.
 *
 * When a real exchange is configured the live path owns buying and selling and
 * this route refuses, so the two can never both be live at once.
 */

function off() {
  return json({ error: "The practice account isn't switched on." }, { status: 404 });
}

/** MYR as a float from the price feed, to sen as an integer, once, here. */
function toSen(priceMyr: number): bigint {
  if (!Number.isFinite(priceMyr) || priceMyr <= 0) throw new DemoTradeError("No price for that coin right now.");
  return BigInt(Math.round(priceMyr * 100));
}

export async function GET(req: Request) {
  try {
    if (!featureOn("demoTrading")) return off();
    const wallet = requireWallet(req);
    rateLimit("read", `${clientKey(req)}:${wallet}:demo-trade`);
    const account = await demoAccount(wallet);
    // Reprice every holding at the moment it is read, so the screen never
    // shows a value that was true an hour ago without saying so.
    const holdings = await Promise.all(
      account.holdings.map(async (h) => {
        try {
          const detail = await getCoinDetail(h.coinId, "myr");
          const priceSen = toSen(detail.price);
          const { valueSen, changeSen } = holdingValue(h, priceSen);
          return {
            coinId: h.coinId,
            symbol: h.symbol,
            units: h.units.toString(),
            unitScale: UNIT_SCALE.toString(),
            costSen: h.costSen.toString(),
            valueSen: valueSen.toString(),
            changeSen: changeSen.toString(),
          };
        } catch {
          // A coin CoinGecko cannot price right now is still held; the screen
          // shows the holding and says the value is unknown rather than
          // printing a figure nobody can stand behind.
          return {
            coinId: h.coinId,
            symbol: h.symbol,
            units: h.units.toString(),
            unitScale: UNIT_SCALE.toString(),
            costSen: h.costSen.toString(),
            valueSen: null,
            changeSen: null,
          };
        }
      }),
    );
    return json({ demo: true, cashSen: account.cashSen.toString(), holdings });
  } catch (e) {
    return handle(e);
  }
}

const Order = z
  .object({
    coinId: z.string().min(1).max(120).regex(/^[a-z0-9][a-z0-9-]*$/),
    symbol: z.string().min(1).max(24),
    side: z.enum(["buy", "sell"]),
    /** Sen to spend, for a buy. */
    spendSen: z.string().regex(/^[1-9][0-9]{0,12}$/).optional(),
    /** "all" closes the position; nothing else sells part of one yet. */
    sell: z.literal("all").optional(),
  })
  .strict();

export async function POST(req: Request) {
  try {
    if (!featureOn("demoTrading")) return off();
    // A configured exchange owns the real thing; practice is not an
    // alternative route to it.
    if (exchangeConfig()) return json({ error: "Buying and selling go through the exchange." }, { status: 409 });
    const wallet = requireWallet(req);
    rateLimit("order", `${clientKey(req)}:${wallet}:demo-trade`);
    const body = Order.parse(await req.json());
    if (body.side === "buy" && !body.spendSen) return json({ error: "Enter an amount to trade." }, { status: 400 });
    if (body.side === "sell" && body.sell !== "all") return json({ error: "Selling part of a holding isn't built yet." }, { status: 400 });

    const detail = await getCoinDetail(body.coinId, "myr");
    const priceSen = toSen(detail.price);
    const { fill, account } = await demoTrade({
      wallet,
      coinId: body.coinId,
      symbol: detail.symbol.toUpperCase(),
      side: body.side,
      spendSen: body.spendSen ? BigInt(body.spendSen) : undefined,
      units: body.side === "sell" ? "all" : undefined,
      priceSen,
    });

    return json({
      demo: true,
      side: body.side,
      symbol: detail.symbol.toUpperCase(),
      priceSen: priceSen.toString(),
      units: fill.units.toString(),
      unitScale: UNIT_SCALE.toString(),
      senMoved: fill.sen.toString(),
      cashSen: account.cashSen.toString(),
    });
  } catch (e) {
    if (e instanceof DemoTradeError) return json({ error: e.message }, { status: 400 });
    return handle(e);
  }
}
