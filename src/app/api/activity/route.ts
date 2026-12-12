import { and, desc, eq, inArray, or } from "drizzle-orm";
import { getDb } from "@/server/db";
import { deposits, exchangeAccts, linkedWallets, orders, shops, transfers, users } from "@/server/db/schema";
import { toView } from "@/server/orders";
import { isLinkedWalletKind, type ActivityItem, type LinkedWalletKind } from "@/lib/activity";
import { getFx } from "@/server/coingecko";
import { valueSen } from "@/server/spend";
import { handle, json } from "@/server/http";
import { ADDRESS_RE, optionalWallet } from "@/server/wallet-auth";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { publicConfig } from "@/lib/config";
import { tokenByMint } from "@/lib/solana/tokens";
import { EXCHANGES, last4 } from "@/lib/cashout";
import { listDeposits } from "@/server/deposits";
import { clampActivityLimit } from "@/lib/activity";

// Home activity: café payments, sends and receives, cash-outs, deposits. A send shows
// on both sides (spec 1: "receipt on both sides"). Swaps and converts aren't
// listed: the app doesn't record them anywhere yet.
//
// The amounts are public on Solana anyway; what Splashz adds isn't. Without
// the owner's wallet proof (the app sends one it already has, never asks),
// saved exchange names, linked-wallet labels and refused deposits are left out.

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const owner = url.searchParams.get("owner") ?? "";
    if (!ADDRESS_RE.test(owner)) return json({ error: "Bad address." }, { status: 400 });
    // How many rows the caller wants. Home asks for the default handful; the
    // full history asks for more. Clamped, because the number reaches three
    // separate queries and a caller should not be able to set it to a million.
    const limit = clampActivityLimit(url.searchParams.get("limit"));
    rateLimit("activity", `${clientKey(req)}:${owner}`);
    const mine = optionalWallet(req) === owner;
    const db = await getDb();
    const paid = await db
      .select()
      .from(orders)
      .innerJoin(shops, eq(orders.shopId, shops.id))
      .where(and(eq(orders.payer, owner), eq(orders.status, "paid")))
      .orderBy(desc(orders.paidAt))
      .limit(limit);
    const moves = await db
      .select()
      .from(transfers)
      .where(or(eq(transfers.fromUser, owner), eq(transfers.toUser, owner)))
      .orderBy(desc(transfers.createdAt))
      .limit(limit);

    const others = [...new Set(moves.map((m) => (m.fromUser === owner ? m.toUser : m.fromUser)))];
    const people = others.length
      ? await db.select({ address: users.walletAddress, handle: users.handle }).from(users).where(inArray(users.walletAddress, others))
      : [];
    const handles = new Map(people.filter((p) => p.handle).map((p) => [p.address!, p.handle!]));
    const me = await db.select({ id: users.id }).from(users).where(eq(users.walletAddress, owner)).limit(1);
    const saved = me[0] && mine ? await db.select().from(exchangeAccts).where(eq(exchangeAccts.userId, me[0].id)) : [];
    const exchangeByAddr = new Map(saved.map((s) => [s.address, EXCHANGES[s.exchange].name]));
    const fx = await getFx().catch(() => null);

    // Money in from outside Splash, with its check state. A Splash send shows once, as "received".
    // Café takings come in as order payments: shown once, not as a deposit too.
    const listed = await listDeposits(owner, limit);
    const sigs = listed.map((d) => d.txSig);
    const takings = sigs.length
      ? await db
          .select({ sig: orders.txSig })
          .from(orders)
          .innerJoin(shops, eq(orders.shopId, shops.id))
          .where(and(eq(shops.walletAddress, owner), inArray(orders.txSig, sigs)))
      : [];
    const takingSigs = new Set(takings.map((t) => t.sig));
    const ins = listed.filter(
      (d) => d.symbol !== "token" && !moves.some((m) => m.txSig === d.txSig) && !takingSigs.has(d.txSig) && (mine || d.state !== "rejected"),
    );
    // "From your Phantom": the kind of linked wallet each deposit came from.
    const linkedIds = ins.filter((d) => d.sourceKind === "linked").map((d) => d.id);
    const walletKinds = new Map<string, LinkedWalletKind>();
    if (linkedIds.length && me[0] && mine) {
      const rows = await db
        .select({ id: deposits.id, kind: linkedWallets.kind })
        .from(deposits)
        .innerJoin(linkedWallets, and(eq(linkedWallets.address, deposits.sourceAddress), eq(linkedWallets.userId, deposits.userId)))
        .where(and(inArray(deposits.id, linkedIds), eq(deposits.userId, me[0].id)));
      for (const r of rows) if (isLinkedWalletKind(r.kind)) walletKinds.set(r.id, r.kind);
    }

    const items: ActivityItem[] = [
      ...paid.map((r) => ({ kind: "order" as const, at: (r.orders.paidAt ?? r.orders.createdAt).toISOString(), order: toView(r.orders, r.shops) })),
      ...moves.map((m) => {
        const outgoing = m.fromUser === owner;
        const other = outgoing ? m.toUser : m.fromUser;
        const token = tokenByMint(publicConfig.cluster, m.mint);
        const exchange = outgoing ? (exchangeByAddr.get(other) ?? (m.via === "cashout" ? "exchange" : undefined)) : undefined;
        return {
          kind: exchange ? ("cashout" as const) : outgoing ? ("sent" as const) : ("received" as const),
          at: m.createdAt.toISOString(),
          id: m.id,
          who: exchange ? `My ${exchange}` : handles.has(other) ? `@${handles.get(other)}` : `··${last4(other)}`,
          symbol: token?.symbol ?? "token",
          decimals: token?.decimals ?? 6,
          amountBase: m.amountBase.toString(),
          // The RM value stored at send time when there is one, else today's.
          sen: m.myrSen !== null ? String(m.myrSen) : token && fx ? valueSen(token, m.amountBase, fx).toString() : null,
          txSig: m.txSig,
        };
      }),
      ...ins.map((d) => ({
        kind: "deposit" as const,
        at: d.at,
        id: d.id,
        from: d.from,
        source: mine ? d.sourceKind : null,
        wallet: walletKinds.get(d.id) ?? null,
        symbol: d.symbol,
        decimals: d.decimals,
        amountBase: d.amountBase,
        sen: d.sen,
        txSig: d.txSig,
        state: d.state,
      })),
    ].sort((a, b) => b.at.localeCompare(a.at));

    return json({ items: items.slice(0, limit) });
  } catch (e) {
    return handle(e);
  }
}
