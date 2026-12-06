import { describe, expect, it } from "vitest";
import { checkNickname, NICKNAME_MAX } from "@/lib/nickname";

describe("recipient nicknames", () => {
  it("trims, and empty means no nickname", () => {
    expect(checkNickname("  Mak  ")).toEqual({ ok: true, nickname: "Mak" });
    expect(checkNickname("Abang   Faiz")).toEqual({ ok: true, nickname: "Abang Faiz" });
    expect(checkNickname("   ")).toEqual({ ok: true, nickname: null });
    expect(checkNickname(null)).toEqual({ ok: true, nickname: null });
    expect(checkNickname(undefined)).toEqual({ ok: true, nickname: null });
  });

  it("at most 40 characters (counted as people see them)", () => {
    expect(checkNickname("a".repeat(NICKNAME_MAX)).ok).toBe(true);
    expect(checkNickname("a".repeat(NICKNAME_MAX + 1))).toEqual({ ok: false, reason: "Keep it to 40 characters." });
    // Emoji count once each, not as two UTF-16 halves.
    expect(checkNickname("😀".repeat(NICKNAME_MAX)).ok).toBe(true);
  });

  it("no control, zero-width or direction-override characters", () => {
    for (const bad of ["Mak\n", "Ma\tk", "Mak\u0000", "Mak‮", "Ma​k", "⁦Mak", "Mak\u007F"]) {
      expect(checkNickname(bad).ok).toBe(false);
    }
    expect(checkNickname("Mei Ling (KL)").ok).toBe(true);
    expect(checkNickname("Kak Siti 🌸").ok).toBe(true);
  });
});
