import { describe, expect, it } from "vitest";
import { addressParts, addressesLookAlike, findLookalike, sharedEnds } from "@/lib/lookalike";

const HATA = "H6s2A9QosWHnPxe2kPZV3Luop6YVqx3TNdYqzgR1n64U";
const RAVI = "6F9wpXF32Xft8jEKLHawJj2XYNrQ5kkXNMB7d5jvNdY5";
const MEILING = "GJfHjE4qit2XcXzza8AUsmPS6n7bhW6H2MSsBW8T2cEj";

/** Keep `start` and `end` characters of `addr`, swap everything between. */
const fake = (addr: string, start: number, end: number) =>
  addr.slice(0, start) + "z".repeat(addr.length - start - end) + addr.slice(addr.length - end);

describe("sharedEnds", () => {
  it("counts matching characters at each end", () => {
    expect(sharedEnds(HATA, fake(HATA, 4, 4))).toEqual({ start: 4, end: 4 });
    expect(sharedEnds(HATA, RAVI)).toEqual({ start: 0, end: 0 });
  });

  it("never counts a character twice", () => {
    expect(sharedEnds("abcab", "ab")).toEqual({ start: 2, end: 0 });
    const s = sharedEnds(HATA, HATA);
    expect(s.start + s.end).toBe(HATA.length);
  });
});

describe("addressesLookAlike", () => {
  it("flags the classic fake: same first 4 and last 4", () => {
    expect(addressesLookAlike(HATA, fake(HATA, 4, 4))).toBe(true);
  });

  it("flags a fake that copies only the last 4, which is what Splashz shows", () => {
    expect(addressesLookAlike(HATA, fake(HATA, 0, 4))).toBe(true);
  });

  it("flags a fake that copies only the first 4", () => {
    expect(addressesLookAlike(HATA, fake(HATA, 4, 0))).toBe(true);
  });

  it("flags 5 characters split between the ends", () => {
    expect(addressesLookAlike(HATA, fake(HATA, 2, 3))).toBe(true);
    expect(addressesLookAlike(HATA, fake(HATA, 3, 2))).toBe(true);
  });

  it("leaves unrelated and identical addresses alone", () => {
    expect(addressesLookAlike(HATA, HATA)).toBe(false);
    expect(addressesLookAlike(HATA, RAVI)).toBe(false);
    expect(addressesLookAlike(HATA, MEILING)).toBe(false);
    expect(addressesLookAlike(HATA, fake(HATA, 2, 2))).toBe(false);
    expect(addressesLookAlike(HATA, fake(HATA, 3, 1))).toBe(false);
  });
});

describe("findLookalike", () => {
  const known = [
    { address: RAVI, label: "@ravi_k" },
    { address: HATA, label: "your saved Hata address" },
  ];

  it("names the address being copied", () => {
    expect(findLookalike(fake(HATA, 0, 4), known)).toEqual({ address: HATA, label: "your saved Hata address" });
  });

  it("is null for the real address or a stranger", () => {
    expect(findLookalike(HATA, known)).toBeNull();
    expect(findLookalike(MEILING, known)).toBeNull();
    expect(findLookalike(MEILING, [])).toBeNull();
  });
});

describe("addressParts", () => {
  it("splits into matching start, different middle, matching end", () => {
    const f = fake(HATA, 4, 4);
    expect(addressParts(f, HATA)).toEqual([
      { text: "H6s2", same: true },
      { text: "z".repeat(HATA.length - 8), same: false },
      { text: "n64U", same: true },
    ]);
    expect(addressParts(HATA, f).map((p) => p.text).join("")).toBe(HATA);
  });

  it("drops empty parts", () => {
    expect(addressParts(RAVI, HATA)).toEqual([{ text: RAVI, same: false }]);
  });
});
