import { describe, expect, it } from "vitest";
import { checkHandle, normalizeHandle } from "@/lib/handles";

describe("handles", () => {
  it("normalizes @ and case", () => {
    expect(normalizeHandle("  @@Aisyah ")).toBe("aisyah");
  });

  it("accepts 3–20 of a-z 0-9 _", () => {
    expect(checkHandle("@sky")).toEqual({ ok: true, handle: "sky" });
    expect(checkHandle("kopi_corner_2026")).toEqual({ ok: true, handle: "kopi_corner_2026" });
  });

  it("rejects short, long and odd characters", () => {
    expect(checkHandle("ab").ok).toBe(false);
    expect(checkHandle("a".repeat(21)).ok).toBe(false);
    expect(checkHandle("ais.yah").ok).toBe(false);
    expect(checkHandle("aisyah!").ok).toBe(false);
  });

  it("holds back names that could pose as Splash staff", () => {
    for (const h of ["support", "splash", "Admin", "splash_help", "pay_support", "movelabs"]) {
      expect(checkHandle(h).ok, h).toBe(false);
    }
  });
});
