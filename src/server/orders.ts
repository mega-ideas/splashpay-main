import "server-only";
import { SPLASH_FEE_BPS } from "@/lib/shops";
import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { address, getBase58Decoder, type Address } from "@solana/kit";
import { getDb } from "@/server/db";
import { menuItems, orders, shops, type Order, type Shop } from "@/server/db/schema";
import { checkoutQuote, routeAgrees, PayTokenUnavailableError, type CheckoutQuote } from "@/server/quote";
import { quoteExactOut, swapInstructions } from "@/server/jupiter";
import { buildCheckoutTransaction, type BuiltTransaction } from "@/server/checkout-tx";
import { TxTooLargeError } from "@/server/tx";
import { signIntent } from "@/server/intent-signer";
import { withRpc } from "@/server/solana";
import { publicConfig } from "@/lib/config";
import { priceCart, transition, effectiveStatus, CartError, type CartLine, type OrderStatus } from "@/lib/orders/state";
import { verifyPayment, VERIFY_MESSAGES, type ObservedTransaction } from "@/lib/orders/verify";
import { PAY_SYMBOLS, payerSpent, shopListingCheck, type PaySymbol } from "@/lib/orders/pay";
import { decodeShopAccount } from "@/lib/solana/shop-admin";
import { settlementToken } from "@/lib/solana/tokens";
import { PriceUnavailableError } from "@/server/coingecko";
import {
  associatedTokenAddress,
  ed25519Instruction,
  encodeIntent,
  ledgerIsPaid,
  ledgerPda,
  ledgerPage,
  MAX_INTENT_TTL_SECS,
  payInstruction,
  shopIdFromSlug,
  shopPda,
} from "@/lib/solana/splash-pay";
import { emitOrderEvent } from "@/server/feed";
import { assertSpendable } from "@/server/deposits";
import { enforceDailyCap } from "@/server/spend";

export class CheckoutError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const INTENT_TTL_SECS = 600;
const SWAP_SLIPPAGE_BPS = 100;
/** Jupiter route widths to try, widest first, until the payment fits in one transaction. */
const SWAP_MAX_ACCOUNTS = [40, 30, 22] as const;
/** Per-order ceiling during judging (spec 7: mainnet spending cap). */
export const MAX_ORDER_SEN = 20_000;

export async function getShopBySlug(slug: string): Promise<{ shop: Shop; menu: (typeof menuItems.$inferSelect)[] } | null> {
  const db = await getDb();
  const [shop] = await db.select().from(shops).where(eq(shops.slug, slug));
  if (!shop) return null;
  const menu = await db.select().from(menuItems).where(eq(menuItems.shopId, shop.id)).orderBy(menuItems.sort);
  return { shop, menu };
}

function programId(): Address {
  if (!publicConfig.programId) throw new CheckoutError("Payments aren't switched on here yet (NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID).", 503);
  return address(publicConfig.programId);
}

export interface ShopWalletCheck {
  ok: boolean;
  /** The shop's own wallet on file, where the payment goes. */
  wallet: string;
  detail: string;
}

/** Compare the wallet on file with the shop's on-chain Splash Menus listing. */
export async function checkShopWallet(shop: Shop): Promise<ShopWalletCheck> {
  const wallet = shop.walletAddress;
  if (!publicConfig.programId) return { ok: false, wallet, detail: "Payments aren't switched on here yet" };
  try {
    const settle = settlementToken(publicConfig.cluster);
    const [pda, ata] = await Promise.all([
      shopPda(address(publicConfig.programId), shopIdFromSlug(shop.slug)),
      associatedTokenAddress(address(wallet), address(settle.mint), address(settle.tokenProgram)),
    ]);
    const res = await withRpc((rpc) => rpc.getMultipleAccounts([pda, ata], { encoding: "base64", commitment: "confirmed" }).send());
    const [shopAcct, ataAcct] = res.value;
    const onchain = shopAcct ? decodeShopAccount(Uint8Array.from(Buffer.from(shopAcct.data[0], "base64"))) : null;
    return { wallet, ...shopListingCheck(onchain, wallet, Boolean(ataAcct)) };
  } catch {
    return { ok: false, wallet, detail: "Couldn't check the shop's wallet on Solana. Try again in a minute." };
  }
}

/** Load a live shop and price a cart from its own menu. */
async function loadCart(shopSlug: string, items: CartLine[], payer?: string) {
  const found = await getShopBySlug(shopSlug);
  if (!found) throw new CheckoutError("We couldn't find that shop.", 404);
  const { shop, menu } = found;
  if (shop.status !== "live" || !shop.walletAddress) throw new CheckoutError("This shop isn't taking payments yet.", 409);
  if (payer && shop.walletAddress === payer) throw new CheckoutError("You can't pay your own shop.");
  let priced;
  try {
    priced = priceCart(items, menu);
  } catch (e) {
    if (e instanceof CartError) throw new CheckoutError(e.message);
    throw e;
  }
  if (priced.totalSen > MAX_ORDER_SEN) throw new CheckoutError("Orders are capped at RM 200 for now.");
  return { shop, priced };
}

async function quoteFor(totalSen: number, payWith: PaySymbol): Promise<CheckoutQuote> {
  try {
    return await checkoutQuote(totalSen, payWith);
  } catch (e) {
    if (e instanceof PayTokenUnavailableError) throw new CheckoutError(e.message);
    throw e;
  }
}

export interface PayOption {
  symbol: PaySymbol;
  available: boolean;
  /** Why it can't be used (not on this network, prices down). */
  reason: string | null;
  quote: CheckoutQuote | null;
}

export interface PayReview {
  shop: { slug: string; name: string; isDemo: boolean; table: string };
  lines: ReturnType<typeof priceCart>["lines"];
  totalSen: number;
  options: PayOption[];
  shopWallet: ShopWalletCheck;
}

/**
 * The "Pay the café" review step: price the cart and quote it in each pay
 * token, plus the shop-wallet check. Allocates nothing: no order, no ledger bit.
 */
export async function reviewCheckout(input: { shopSlug: string; table: string; items: CartLine[]; payer?: string }): Promise<PayReview> {
  const { shop, priced } = await loadCart(input.shopSlug, input.items, input.payer);
  const [shopWallet, ...quotes] = await Promise.all([
    checkShopWallet(shop),
    ...PAY_SYMBOLS.map((sym) => checkoutQuote(priced.totalSen, sym).then(
      (quote): PayOption => ({ symbol: sym, available: true, reason: null, quote }),
      (e: unknown): PayOption => ({
        symbol: sym,
        available: false,
        reason:
          e instanceof PayTokenUnavailableError
            ? publicConfig.cluster === "devnet"
              ? "Not on devnet"
              : "Not available here"
            : e instanceof PriceUnavailableError
              ? "Prices unavailable right now"
              : "Can't quote this right now",
        quote: null,
      }),
    )),
  ]);
  return {
    shop: { slug: shop.slug, name: shop.name, isDemo: shop.isDemo, table: input.table },
    lines: priced.lines,
    totalSen: priced.totalSen,
    options: quotes,
    shopWallet,
  };
}

export interface CreatedCheckout {
  orderId: string;
  orderSeq: number;
  memo: string;
  shop: { slug: string; name: string; isDemo: boolean; table: string };
  lines: ReturnType<typeof priceCart>["lines"];
  quote: CheckoutQuote;
  route: { label: string; payInBase: string; maxPayInBase: string } | null;
  /** What the customer pays: exact for direct payments, Jupiter's quote for swaps. */
  payAmountBase: string;
  shopWallet: ShopWalletCheck;
  transaction: BuiltTransaction | null;
  expiresAt: string;
}

export async function createCheckout(input: {
  shopSlug: string;
  table: string;
  items: CartLine[];
  payer: string;
  payWith?: PaySymbol;
}): Promise<CreatedCheckout> {
  const pid = programId();
  const payer = address(input.payer);
  const { shop, priced } = await loadCart(input.shopSlug, input.items, input.payer);
  // The per-wallet daily limit (RM 200 a day on mainnet during judging).
  await enforceDailyCap(input.payer, BigInt(priced.totalSen));

  let quote = await quoteFor(priced.totalSen, input.payWith ?? "USDC");
  // Money from a deposit that's still being checked isn't used to pay (D19).
  if (quote.ok) await assertSpendable(input.payer, quote.pay.token, BigInt(quote.pay.estimateBase));
  const settleMint = address(quote.settle.token.mint);
  const tokenProgram = address(quote.settle.token.tokenProgram);
  const settleAmount = BigInt(quote.settle.amountBase);
  const shopAddress = await shopPda(pid, shopIdFromSlug(shop.slug));

  const shopWallet = await checkShopWallet(shop);
  if (quote.ok && !shopWallet.ok) quote = { ...quote, ok: false, reason: shopWallet.detail };

  // Quote the swap before allocating the order, so the order records the
  // amount the customer is asked to pay.
  let jq: Awaited<ReturnType<typeof quoteExactOut>> | null = null;
  if (quote.ok && quote.swap) {
    jq = await quoteExactOut({
      inputMint: quote.pay.token.mint,
      outputMint: quote.settle.token.mint,
      outAmount: settleAmount,
      slippageBps: SWAP_SLIPPAGE_BPS,
    });
    if (!routeAgrees(BigInt(jq.inAmount), BigInt(quote.pay.estimateBase))) {
      quote = { ...quote, ok: false, reason: "Jupiter's price is too far from CoinGecko's. Try again in a minute." };
      jq = null;
    }
  }
  const payAmount = jq ? BigInt(jq.inAmount) : BigInt(quote.pay.estimateBase);

  // Allocate the ledger bit atomically: one order_seq per order, forever.
  const db = await getDb();
  const [seqRow] = await db
    .update(shops)
    .set({ nextOrderSeq: sql`${shops.nextOrderSeq} + 1` })
    .where(eq(shops.id, shop.id))
    .returning({ seq: sql<number>`${shops.nextOrderSeq} - 1` });
  const orderSeq = Number(seqRow!.seq);

  const orderId = `ord_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const memo = `SPL-${orderId}`;
  const expiresAt = BigInt(Math.floor(Date.now() / 1000) + Math.min(INTENT_TTL_SECS, MAX_INTENT_TTL_SECS));

  const intent = encodeIntent({ shop: shopAddress, orderSeq, mint: settleMint, amount: settleAmount, fee: (settleAmount * BigInt(SPLASH_FEE_BPS)) / 10_000n, payer, expiresAt });
  const { signature, publicKey } = signIntent(intent);

  await db.insert(orders).values({
    id: orderId,
    shopId: shop.id,
    table: input.table,
    itemsJson: priced.lines,
    totalMyrSen: priced.totalSen,
    orderSeq,
    payMint: quote.pay.token.mint,
    payAmountBase: payAmount,
    payRateMicro: BigInt(quote.payRateMicro),
    settleMint: settleMint,
    settleAmountBase: settleAmount,
    payer: input.payer,
    referencePubkey: `${shopAddress}:${orderSeq}`,
    memo,
    status: "created",
    intentExpiresAt: new Date(Number(expiresAt) * 1000),
  });

  const base: CreatedCheckout = {
    orderId,
    orderSeq,
    memo,
    shop: { slug: shop.slug, name: shop.name, isDemo: shop.isDemo, table: input.table },
    lines: priced.lines,
    quote,
    route: null,
    payAmountBase: payAmount.toString(),
    shopWallet,
    transaction: null,
    expiresAt: new Date(Number(expiresAt) * 1000).toISOString(),
  };
  if (!quote.ok) return base;

  const pay = await payInstruction({
    programId: pid,
    payer,
    shop: shopAddress,
    settlementWallet: address(shop.walletAddress),
    mint: settleMint,
    tokenProgram,
    orderSeq,
  });
  const ed25519 = ed25519Instruction(publicKey, signature, intent);

  // MYRC direct (and devnet USDC) has no swap: the same `pay` instruction
  // moves the settle token from the customer's account to the shop's.
  if (!jq) {
    base.transaction = await buildCheckoutTransaction({ payer, swapInstructions: [], lookupTables: [], ed25519, pay, memo });
    return base;
  }

  // The swap plus ed25519, pay and memo must fit in one 1,232-byte
  // transaction. If Jupiter's route is too wide, ask for a narrower one.
  for (let i = 0; i < SWAP_MAX_ACCOUNTS.length; i++) {
    if (i > 0) {
      const narrower = await quoteExactOut({
        inputMint: quote.pay.token.mint,
        outputMint: quote.settle.token.mint,
        outAmount: settleAmount,
        slippageBps: SWAP_SLIPPAGE_BPS,
        maxAccounts: SWAP_MAX_ACCOUNTS[i],
      }).catch(() => null);
      if (!narrower || !routeAgrees(BigInt(narrower.inAmount), BigInt(quote.pay.estimateBase))) continue;
      jq = narrower;
      await db.update(orders).set({ payAmountBase: BigInt(jq.inAmount) }).where(eq(orders.id, orderId));
      base.payAmountBase = jq.inAmount;
    }
    const swapIxs = await swapInstructions(jq, input.payer);
    base.route = { label: swapIxs.routeLabel, payInBase: jq.inAmount, maxPayInBase: jq.otherAmountThreshold };
    try {
      base.transaction = await buildCheckoutTransaction({
        payer,
        swapInstructions: swapIxs.instructions,
        lookupTables: swapIxs.lookupTables,
        ed25519,
        pay,
        memo,
      });
      return base;
    } catch (e) {
      if (!(e instanceof TxTooLargeError)) throw e;
    }
  }
  base.route = null;
  base.quote = { ...quote, ok: false, reason: "This swap route is too big for one payment right now. Try again in a minute, or pay in MYRC." };
  return base;
}

export interface OrderView {
  id: string;
  orderSeq: number;
  status: OrderStatus;
  table: string;
  lines: ReturnType<typeof priceCart>["lines"];
  totalSen: number;
  settleMint: string;
  settleAmountBase: string;
  payMint: string | null;
  /** What the customer paid in the pay token (exact once verified). */
  payAmountBase: string | null;
  /** RM per 1 pay token in millionths, at quote time. */
  payRateMicro: string | null;
  txSig: string | null;
  createdAt: string;
  paidAt: string | null;
  /** When the café marked it served. */
  servedAt: string | null;
  shop: { slug: string; name: string; isDemo: boolean };
}

export function toView(o: Order, shop: Pick<Shop, "slug" | "name" | "isDemo">): OrderView {
  return {
    id: o.id,
    orderSeq: o.orderSeq,
    status: effectiveStatus(o.status, o.intentExpiresAt),
    table: o.table,
    lines: o.itemsJson as OrderView["lines"],
    totalSen: o.totalMyrSen,
    settleMint: o.settleMint,
    settleAmountBase: o.settleAmountBase.toString(),
    payMint: o.payMint,
    payAmountBase: o.payAmountBase?.toString() ?? null,
    payRateMicro: o.payRateMicro?.toString() ?? null,
    txSig: o.txSig,
    createdAt: o.createdAt.toISOString(),
    paidAt: o.paidAt?.toISOString() ?? null,
    servedAt: o.servedAt?.toISOString() ?? null,
    shop: { slug: shop.slug, name: shop.name, isDemo: shop.isDemo },
  };
}

export async function getOrder(orderId: string): Promise<{ order: Order; shop: Shop } | null> {
  const db = await getDb();
  const rows = await db.select().from(orders).innerJoin(shops, eq(orders.shopId, shops.id)).where(eq(orders.id, orderId));
  const r = rows[0];
  return r ? { order: r.orders, shop: r.shops } : null;
}

export async function fetchObserved(signature: string): Promise<ObservedTransaction | null> {
  const tx = await withRpc((rpc) =>
    rpc
      .getTransaction(signature as Parameters<typeof rpc.getTransaction>[0], {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0,
        encoding: "json",
      })
      .send(),
  );
  if (!tx?.meta) return null;
  return {
    err: tx.meta.err,
    logs: tx.meta.logMessages ?? [],
    preTokenBalances: (tx.meta.preTokenBalances ?? []).map((b) => ({
      accountIndex: b.accountIndex,
      mint: b.mint,
      owner: b.owner,
      uiTokenAmount: { amount: b.uiTokenAmount.amount },
    })),
    postTokenBalances: (tx.meta.postTokenBalances ?? []).map((b) => ({
      accountIndex: b.accountIndex,
      mint: b.mint,
      owner: b.owner,
      uiTokenAmount: { amount: b.uiTokenAmount.amount },
    })),
  };
}

export type VerifyOutcome =
  | { status: "paid"; order: OrderView }
  | { status: "pending"; order: OrderView }
  | { status: "rejected"; message: string; order: OrderView };

/**
 * Verify an order against a signature, or (no signature) by scanning recent
 * transactions on the shop's ledger page. Moves the order forward only.
 */
export async function verifyOrder(orderId: string, signature?: string): Promise<VerifyOutcome> {
  const found = await getOrder(orderId);
  if (!found) throw new CheckoutError("Order not found.", 404);
  const { order, shop } = found;
  if (order.status === "paid") return { status: "paid", order: toView(order, shop) };
  if (!order.payer) throw new CheckoutError("Order has no payer.");

  const pid = programId();
  const shopAddress = await shopPda(pid, shopIdFromSlug(shop.slug));
  const want = {
    programId: pid,
    onchainShop: shopAddress,
    orderSeq: order.orderSeq,
    settleMint: order.settleMint,
    settleAmountBase: order.settleAmountBase,
    settlementWallet: shop.walletAddress,
    payer: order.payer,
  };

  const candidates: string[] = [];
  if (signature) {
    if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature)) throw new CheckoutError("That isn't a Solana signature.");
    candidates.push(signature);
  } else {
    const ledger = await ledgerPda(pid, shopAddress, ledgerPage(order.orderSeq));
    const sigs = await withRpc((rpc) => rpc.getSignaturesForAddress(ledger, { limit: 25, commitment: "confirmed" }).send());
    candidates.push(...sigs.filter((s) => s.err === null).map((s) => s.signature));
  }

  let lastReason: string | null = null;
  for (const sig of candidates) {
    const observed = await fetchObserved(sig);
    if (!observed) continue;
    const r = verifyPayment(observed, want);
    if (r.ok) {
      const db = await getDb();
      const next = transition(order.status, "paid");
      // Record what the customer actually paid (a swap may take less than its cap).
      const spent = order.payMint ? payerSpent(observed, order.payer, order.payMint) : null;
      const [updated] = await db
        .update(orders)
        .set({ status: next, txSig: sig, paidAt: new Date(), ...(spent ? { payAmountBase: spent } : {}) })
        .where(and(eq(orders.id, order.id), sql`${orders.status} <> 'paid'`))
        .returning();
      const final = updated ?? (await getOrder(order.id))!.order;
      const view = toView(final, shop);
      if (updated) emitOrderEvent(shop.slug, view);
      return { status: "paid", order: view };
    }
    if (signature) lastReason = VERIFY_MESSAGES[r.reason];
  }
  const view = toView(order, shop);
  return lastReason ? { status: "rejected", message: lastReason, order: view } : { status: "pending", order: view };
}

export async function markPending(orderId: string, signature: string): Promise<void> {
  const db = await getDb();
  await db
    .update(orders)
    .set({ status: "pending", txSig: signature })
    .where(and(eq(orders.id, orderId), eq(orders.status, "created")));
}

/** Is the order's bit already set on-chain? Used before showing a Pay button. */
export async function isPaidOnChain(order: Order, slug: string): Promise<boolean> {
  const pid = programId();
  const shopAddress = await shopPda(pid, shopIdFromSlug(slug));
  const ledger = await ledgerPda(pid, shopAddress, ledgerPage(order.orderSeq));
  const info = await withRpc((rpc) => rpc.getAccountInfo(ledger, { encoding: "base64" }).send());
  if (!info.value) return false;
  return ledgerIsPaid(Uint8Array.from(Buffer.from(info.value.data[0], "base64")), order.orderSeq);
}

export async function shopFeed(slug: string, sinceHours = 24) {
  const db = await getDb();
  const [shop] = await db.select().from(shops).where(eq(shops.slug, slug));
  if (!shop) return null;
  const since = new Date(Date.now() - sinceHours * 3600_000);
  const rows = await db
    .select()
    .from(orders)
    .where(and(eq(orders.shopId, shop.id), eq(orders.status, "paid"), gte(orders.paidAt, since)))
    .orderBy(desc(orders.paidAt))
    .limit(100);
  return { shop, orders: rows.map((o) => toView(o, shop)) };
}

export class NotOwnerError extends CheckoutError {
  constructor() {
    super("Only the shop's owner can do that.", 401);
  }
}

/**
 * The café marks a paid order served. Idempotent: a second tap keeps the
 * first time. `authorised` is the owner check, done by the caller.
 */
export async function markServed(orderId: string, authorised: (shop: Shop) => boolean): Promise<OrderView> {
  const found = await getOrder(orderId);
  if (!found) throw new CheckoutError("Order not found.", 404);
  const { order, shop } = found;
  if (!authorised(shop)) throw new NotOwnerError();
  if (order.status !== "paid") throw new CheckoutError("Only paid orders can be marked served.", 409);
  if (order.servedAt) return toView(order, shop);
  const db = await getDb();
  const [updated] = await db
    .update(orders)
    .set({ servedAt: new Date() })
    .where(and(eq(orders.id, order.id), isNull(orders.servedAt)))
    .returning();
  return toView(updated ?? (await getOrder(order.id))!.order, shop);
}

export const _internal = { getBase58Decoder, associatedTokenAddress };
