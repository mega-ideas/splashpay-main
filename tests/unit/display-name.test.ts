import { describe, expect, it } from "vitest";
import { DISPLAY_NAME_MAX, checkDisplayName } from "@/lib/display-name";

describe("display name", () => {
  it("trims and accepts an ordinary name", () => {
    expect(checkDisplayName("  Sky  ")).toEqual({ ok: true, name: "Sky" });
    expect(checkDisplayName("Nur Aisyah binti Ahmad")).toEqual({ ok: true, name: "Nur Aisyah binti Ahmad" });
    expect(checkDisplayName("Kopi O'Neill-Tan")).toEqual({ ok: true, name: "Kopi O'Neill-Tan" });
  });

  it("accepts non-Latin names and emoji", () => {
    expect(checkDisplayName("陈美玲")).toEqual({ ok: true, name: "陈美玲" });
    expect(checkDisplayName("Sky ☕")).toEqual({ ok: true, name: "Sky ☕" });
  });

  it("refuses empty or whitespace-only names", () => {
    expect(checkDisplayName("").ok).toBe(false);
    expect(checkDisplayName("   ").ok).toBe(false);
    expect(checkDisplayName("\t\n").ok).toBe(false);
  });

  it("refuses anything that isn't a string", () => {
    expect(checkDisplayName(null).ok).toBe(false);
    expect(checkDisplayName(42).ok).toBe(false);
    expect(checkDisplayName(undefined).ok).toBe(false);
  });

  it("allows 40 characters and refuses 41", () => {
    expect(checkDisplayName("a".repeat(DISPLAY_NAME_MAX))).toEqual({ ok: true, name: "a".repeat(40) });
    const long = checkDisplayName("a".repeat(DISPLAY_NAME_MAX + 1));
    expect(long).toEqual({ ok: false, reason: "40 characters at most." });
  });

  it("counts characters, not UTF-16 units, and the limit applies after trimming", () => {
    expect(checkDisplayName("☕".repeat(40)).ok).toBe(true);
    expect(checkDisplayName("😀".repeat(40)).ok).toBe(true);
    expect(checkDisplayName("😀".repeat(41)).ok).toBe(false);
    expect(checkDisplayName(`  ${"a".repeat(40)}  `).ok).toBe(true);
  });

  it("refuses control characters, line breaks and bidi overrides", () => {
    expect(checkDisplayName("Sky\nAdmin").ok).toBe(false);
    expect(checkDisplayName("Sky\u0000").ok).toBe(false);
    expect(checkDisplayName("Sky\u0007x").ok).toBe(false);
    expect(checkDisplayName("Sky\u2028x").ok).toBe(false);
    expect(checkDisplayName("Sky\u202Ex").ok).toBe(false);
  });

  it("refuses @, including the full-width one, so a name can't pass for a handle", () => {
    expect(checkDisplayName("@sky")).toEqual({ ok: false, reason: "Leave out the @. Your @handle shows under your name." });
    expect(checkDisplayName("sky@splash").ok).toBe(false);
    expect(checkDisplayName("\uFF20sky").ok).toBe(false);
  });
});
