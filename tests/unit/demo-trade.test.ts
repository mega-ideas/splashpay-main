import { describe, expect, it } from "vitest";
import { DEMO_START_SEN, DemoTradeError, UNIT_SCALE, buy, pnl, sell, unitsFor, valueOf } from "@/lib/trade/demo";

/**
 * The practice account's arithmetic.
 *
 * It is practice money, which is exactly why the sums have to be right: the
 * whole point of the thing is to show someone what a trade does, and an
 * account that drifts from the sum of its own fills shows them something
 * false.
 */

const FLAT = { units: 0n, costSen: 0n };
/** RM 500.00 a unit, in sen. */
const PRICE = 50_000n;

describe("sizing a fill", () => {
  it("buys the units the money covers", () => {
    // RM 100.00 at RM 500.00 a unit is 0.2 units.
    expect(unitsFor(10_000n, PRICE)).toBe(UNIT_SCALE / 5n);
  });

  it("truncates rather than handing over units nobody paid for", () => {
    // 1 sen at RM 500.00 buys 0.00002 units exactly; one sen less does not.
    expect(unitsFor(1n, PRICE)).toBe(2_000n);
    expect(unitsFor(1n, 300_001n)).toBe(333n);
  });

  it("refuses a price or an amount it cannot use", () => {
    expect(() => unitsFor(100n, 0n)).toThrow(DemoTradeError);
    expect(() => unitsFor(0n, PRICE)).toThrow(DemoTradeError);
    expect(() => unitsFor(-1n, PRICE)).toThrow(DemoTradeError);
  });
});

describe("buying", () => {
  it("moves cash into a position", () => {
    const f = buy(FLAT, DEMO_START_SEN, 10_000n, PRICE);
    expect(f.cashSen).toBe(DEMO_START_SEN - 10_000n);
    expect(f.position.costSen).toBe(10_000n);
    expect(f.position.units).toBe(UNIT_SCALE / 5n);
  });

  it("adds to a position already held, keeping the total cost", () => {
    const first = buy(FLAT, DEMO_START_SEN, 10_000n, PRICE);
    const second = buy(first.position, first.cashSen, 10_000n, 100_000n);
    expect(second.position.costSen).toBe(20_000n);
    expect(second.position.units).toBe(UNIT_SCALE / 5n + UNIT_SCALE / 10n);
  });

  it("refuses to spend money the account does not have", () => {
    expect(() => buy(FLAT, 5_000n, 10_000n, PRICE)).toThrow(/Not enough/);
  });

  it("refuses an amount too small to buy anything at all", () => {
    // One sen against a coin priced at RM 10,000,000 a unit rounds to nothing.
    expect(() => buy(FLAT, DEMO_START_SEN, 1n, 10_000_000_00n)).toThrow(/too small/);
  });
});

describe("selling", () => {
  it("turns units back into cash", () => {
    const bought = buy(FLAT, DEMO_START_SEN, 10_000n, PRICE);
    const sold = sell(bought.position, bought.cashSen, bought.position.units, PRICE);
    // Round trip at one price: back to exactly where we started.
    expect(sold.cashSen).toBe(DEMO_START_SEN);
    expect(sold.position).toEqual({ units: 0n, costSen: 0n });
  });

  it("pays out the gain when the price rose", () => {
    const bought = buy(FLAT, DEMO_START_SEN, 10_000n, PRICE);
    const sold = sell(bought.position, bought.cashSen, bought.position.units, PRICE * 2n);
    expect(sold.cashSen).toBe(DEMO_START_SEN + 10_000n);
  });

  it("takes the cost off in proportion, so what is left keeps its average price", () => {
    const bought = buy(FLAT, DEMO_START_SEN, 10_000n, PRICE);
    const half = bought.position.units / 2n;
    const sold = sell(bought.position, bought.cashSen, half, PRICE * 3n);
    expect(sold.position.units).toBe(half);
    // Half the units sold, so half the cost went with them.
    expect(sold.position.costSen).toBe(5_000n);
  });

  it("clears the cost exactly when the lot goes, leaving no dust", () => {
    // A price that does not divide evenly, so proportional maths would leave
    // a sen of cost against a position of nothing.
    const bought = buy(FLAT, DEMO_START_SEN, 3_333n, 70_007n);
    const sold = sell(bought.position, bought.cashSen, bought.position.units, 70_007n);
    expect(sold.position.units).toBe(0n);
    expect(sold.position.costSen).toBe(0n);
  });

  it("refuses to sell more than is held, or nothing at all", () => {
    const bought = buy(FLAT, DEMO_START_SEN, 10_000n, PRICE);
    expect(() => sell(bought.position, bought.cashSen, bought.position.units + 1n, PRICE)).toThrow(/don't hold/);
    expect(() => sell(bought.position, bought.cashSen, 0n, PRICE)).toThrow(/Enter an amount/);
  });
});

describe("the account never leaks money", () => {
  it("cash plus what the positions are worth equals what it started with, at a flat price", () => {
    let cash = DEMO_START_SEN;
    let pos = FLAT;
    for (const spend of [10_000n, 3_333n, 77n, 250_000n]) {
      const f = buy(pos, cash, spend, 70_007n);
      pos = f.position;
      cash = f.cashSen;
    }
    // Every sen is either still cash or sitting in the position's cost.
    expect(cash + pos.costSen).toBe(DEMO_START_SEN);
    // And selling the lot back at the same price returns all of it, give or
    // take the sen that truncation left in the position.
    const out = sell(pos, cash, pos.units, 70_007n);
    expect(out.cashSen).toBeLessThanOrEqual(DEMO_START_SEN);
    expect(DEMO_START_SEN - out.cashSen).toBeLessThan(10n);
  });
});

describe("what a position is worth now", () => {
  it("reports the value and the change against cost", () => {
    const bought = buy(FLAT, DEMO_START_SEN, 10_000n, PRICE);
    expect(pnl(bought.position, PRICE)).toEqual({ valueSen: 10_000n, changeSen: 0n });
    expect(pnl(bought.position, PRICE * 2n)).toEqual({ valueSen: 20_000n, changeSen: 10_000n });
    expect(pnl(bought.position, PRICE / 2n)).toEqual({ valueSen: 5_000n, changeSen: -5_000n });
  });

  it("values nothing at nothing", () => {
    expect(valueOf(0n, PRICE)).toBe(0n);
    expect(pnl(FLAT, PRICE)).toEqual({ valueSen: 0n, changeSen: 0n });
  });
});
