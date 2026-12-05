import { describe, expect, it } from "vitest";
import { amountToSen, applyKey } from "@/lib/amount-entry";

const type = (keys: string[]) => keys.reduce(applyKey, "");

describe("keypad amount entry", () => {
  it("builds amounts and converts to sen", () => {
    expect(type(["5", "0"])).toBe("50");
    expect(amountToSen("50")).toBe(5000n);
    expect(amountToSen(type(["1", "2", ".", "5"]))).toBe(1250n);
    expect(amountToSen("")).toBe(0n);
    expect(amountToSen("0.")).toBe(0n);
  });

  it("keeps two decimals, one point, no leading zeros, six whole digits", () => {
    expect(type([".", "5", "5", "5"])).toBe("0.55");
    expect(type(["1", ".", ".", "2"])).toBe("1.2");
    expect(type(["0", "0", "7"])).toBe("7");
    expect(type(["9", "9", "9", "9", "9", "9", "9"])).toBe("999999");
  });

  it("deletes", () => {
    expect(type(["1", "2", "back"])).toBe("1");
    expect(applyKey("", "back")).toBe("");
  });
});
