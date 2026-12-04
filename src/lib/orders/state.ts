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

/** An unpaid order whose intent has expired can no longer be paid on-chain. */
export function effectiveStatus(status: OrderStatus, intentExpiresAt: Date | null, now = new Date()): OrderStatus {
  if ((status === "created" || status === "pending") && intentExpiresAt && intentExpiresAt <= now) return "expired";
  return status;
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
