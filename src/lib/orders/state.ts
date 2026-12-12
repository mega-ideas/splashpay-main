// Order state only moves forward (spec 5.1). One reference per order; a
// second tap or a late webhook can never move a paid order back.

export type OrderStatus = "created" | "pending" | "paid" | "expired";

const NEXT: Record<OrderStatus, readonly OrderStatus[]> = {
  created: ["pending", "paid", "expired"],
  pending: ["paid", "expired"],
  paid: [],
  expired: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return NEXT[from].includes(to);
}

export class OrderStateError extends Error {}

export function transition(from: OrderStatus, to: OrderStatus): OrderStatus {
  if (from === to) return from; // idempotent repeat
  if (!canTransition(from, to)) throw new OrderStateError(`order cannot go from ${from} to ${to}`);
  return to;
}

/**
 * After the intent's expiry the program refuses to pay (IntentExpired). A
 * payment that landed in time is confirmed well within this margin.
 */
export const EXPIRY_GRACE_MS = 120_000;

/**
 * What the shop's on-chain ledger bit means for an unpaid order. The program
 * sets the bit in the same instruction that moves the money, so a set bit is
 * paid, and a clear bit after the intent's expiry (plus the grace) means no
 * money moved. Until then the order stays open: the clock alone never says
 * "expired", because a payment may still be confirming.
 */
export function ledgerDecision(bitSet: boolean, intentExpiresAt: Date | null, now = Date.now()): "paid" | "expired" | "open" {
  if (bitSet) return "paid";
  if (intentExpiresAt && now > intentExpiresAt.getTime() + EXPIRY_GRACE_MS) return "expired";
  return "open";
}

export interface CartLine {
  itemId: string;
  qty: number;
}

export interface PricedLine {
  itemId: string;
  name: string;
  qty: number;
  unitSen: number;
  lineSen: number;
}

/**
 * What the listed lines add up to, in sen.
 *
 * The receipt shows a line per item and a total side by side, so the two have
 * to agree exactly. They are integer sen already (never a unit price times a
 * quantity in floats), so this is a plain sum - and a receipt whose lines do
 * not reach its total is a bug worth catching in a test, not rounding to
 * hide.
 */
export function linesTotalSen(lines: readonly PricedLine[]): number {
  return lines.reduce((sum, l) => sum + l.lineSen, 0);
}

export const MAX_QTY_PER_LINE = 20;
export const MAX_LINES = 30;

export class CartError extends Error {}

/**
 * Price a cart from the shop's own menu. The client's prices are never used;
 * unknown, inactive or duplicate items are refused.
 */
export function priceCart(
  lines: CartLine[],
  menu: ReadonlyArray<{ id: string; name: string; priceMyrSen: number; active: boolean }>,
): { lines: PricedLine[]; totalSen: number } {
  if (lines.length === 0) throw new CartError("Your order is empty.");
  if (lines.length > MAX_LINES) throw new CartError("Too many items in one order.");
  const seen = new Set<string>();
  const byId = new Map(menu.map((m) => [m.id, m]));
  let total = 0;
  const priced: PricedLine[] = [];
  for (const l of lines) {
    if (seen.has(l.itemId)) throw new CartError("Duplicate item in order.");
    seen.add(l.itemId);
    if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > MAX_QTY_PER_LINE) throw new CartError("Bad quantity.");
    const item = byId.get(l.itemId);
    if (!item || !item.active) throw new CartError("That item isn't on the menu any more.");
    if (!Number.isSafeInteger(item.priceMyrSen) || item.priceMyrSen <= 0) throw new CartError("Bad menu price.");
    const lineSen = item.priceMyrSen * l.qty;
    total += lineSen;
    priced.push({ itemId: item.id, name: item.name, qty: l.qty, unitSen: item.priceMyrSen, lineSen });
  }
  return { lines: priced, totalSen: total };
}
