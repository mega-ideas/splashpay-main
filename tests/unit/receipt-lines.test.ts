import { describe, expect, it } from "vitest";
import { linesTotalSen } from "@/lib/orders/state";

// The receipt shows a row per item and a total. If those two ever disagree,
// the receipt is wrong in the one way a receipt must never be wrong - so the
// sum is a named function with its own test rather than an inline reduce.

const line = (lineSen: number) => ({ itemId: `i${lineSen}`, name: "Kopi O", qty: 1, unitSen: lineSen, lineSen });

describe("what the receipt's lines add up to", () => {
  it("is zero for an order with no lines", () => {
    expect(linesTotalSen([])).toBe(0);
  });

  it("adds the line totals, not the unit prices", () => {
    // 2 x 250 sen is one line of 500, not 250.
    expect(linesTotalSen([{ itemId: "a", name: "Teh Tarik", qty: 2, unitSen: 250, lineSen: 500 }])).toBe(500);
  });

  it("matches the order total exactly, with no rounding drift", () => {
    const lines = [line(1), line(3), line(7), line(99), line(1234)];
    expect(linesTotalSen(lines)).toBe(1 + 3 + 7 + 99 + 1234);
  });

  it("stays an integer number of sen through a long order", () => {
    // 30 lines is MAX_LINES; every sen value is odd, so any halving shows up.
    const lines = Array.from({ length: 30 }, (_, i) => line(2 * i + 1));
    const total = linesTotalSen(lines);
    expect(Number.isInteger(total)).toBe(true);
    expect(total).toBe(30 * 30); // sum of the first 30 odd numbers
  });

  it("never produces a float, even where decimal money would", () => {
    // 0.1 + 0.2 in ringgit is the classic float trap; in sen it is 10 + 20.
    expect(linesTotalSen([line(10), line(20)])).toBe(30);
  });
});
