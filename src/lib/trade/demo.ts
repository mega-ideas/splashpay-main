/**
 * The arithmetic of a practice trade (16 Dec 2026).
 *
 * Pure, so it can be tested without a database or a price feed. Money is sen
 * and units are 1e8 fixed point, as everywhere else: a float here would lose
 * a hundredth of a cent on every fill and the account would drift away from
 * the sum of its own trades.
 *
 * The one rule that matters: buying then selling the same units at the same
 * price gets you back where you started. A practice account that quietly
 * leaks money teaches the wrong lesson.
 */

export const UNIT_SCALE = 100_000_000n;

/** What a practice account starts with: RM 10,000.00, in sen. */
export const DEMO_START_SEN = 1_000_000n;

export class DemoTradeError extends Error {}

/**
 * Units bought for `spendSen` at `priceSen` per whole unit.
 * Truncates, so the account is never handed units it did not pay for.
 */
export function unitsFor(spendSen: bigint, priceSen: bigint): bigint {
  if (priceSen <= 0n) throw new DemoTradeError("No price for that coin right now.");
  if (spendSen <= 0n) throw new DemoTradeError("Enter an amount to trade.");
  return (spendSen * UNIT_SCALE) / priceSen;
}

/**
 * What `units` are worth at `priceSen`. Truncates the other way for the same
 * reason: a sale never pays out a sen the position cannot cover.
 */
export function valueOf(units: bigint, priceSen: bigint): bigint {
  if (priceSen < 0n) throw new DemoTradeError("No price for that coin right now.");
  return (units * priceSen) / UNIT_SCALE;
}

export interface Position {
  units: bigint;
  costSen: bigint;
}

export interface Fill {
  position: Position;
  cashSen: bigint;
  /** Units added (buy) or removed (sell). */
  units: bigint;
  /** Sen moved out of cash (buy) or into it (sell). */
  sen: bigint;
}

/** Buy `spendSen` worth, at `priceSen`. */
export function buy(position: Position, cashSen: bigint, spendSen: bigint, priceSen: bigint): Fill {
  if (spendSen > cashSen) throw new DemoTradeError("Not enough in your practice account.");
  const units = unitsFor(spendSen, priceSen);
  if (units <= 0n) throw new DemoTradeError("That is too small to buy any of this coin.");
  return {
    position: { units: position.units + units, costSen: position.costSen + spendSen },
    cashSen: cashSen - spendSen,
    units,
    sen: spendSen,
  };
}

/**
 * Sell `units` at `priceSen`.
 *
 * Cost comes off in the same proportion as the units, so what is left keeps
 * the average price it was bought at rather than the whole original cost
 * sitting against a smaller holding.
 */
export function sell(position: Position, cashSen: bigint, units: bigint, priceSen: bigint): Fill {
  if (units <= 0n) throw new DemoTradeError("Enter an amount to sell.");
  if (units > position.units) throw new DemoTradeError("You don't hold that much.");
  const proceeds = valueOf(units, priceSen);
  // Selling the lot clears the cost exactly, so no rounding dust is left
  // behind against a position of zero.
  const costOut = units === position.units ? position.costSen : (position.costSen * units) / position.units;
  return {
    position: { units: position.units - units, costSen: position.costSen - costOut },
    cashSen: cashSen + proceeds,
    units,
    sen: proceeds,
  };
}

/** What a position is worth now, and how that compares with what it cost. */
export function pnl(position: Position, priceSen: bigint): { valueSen: bigint; changeSen: bigint } {
  const valueSen = valueOf(position.units, priceSen);
  return { valueSen, changeSen: valueSen - position.costSen };
}
