import { describe, expect, it } from "vitest";
import {
  AVATAR_SIZE,
  MAX_PHOTO_BYTES,
  coverCrop,
  initials,
  isAvatarDataUrl,
  parseCryptoDetails,
  photoProblem,
  ringgitShort,
  shortAddress,
} from "@/components/me/profile";
import { UNVERIFIED_DAILY_CAP_SEN } from "@/lib/limits";

describe("crypto details setting", () => {
  it("defaults to the simple view; only an explicit 'crypto' turns it on", () => {
    expect(parseCryptoDetails(null)).toBe("simple");
    expect(parseCryptoDetails("")).toBe("simple");
    expect(parseCryptoDetails("true")).toBe("simple");
    expect(parseCryptoDetails("crypto")).toBe("crypto");
  });
});

describe("profile display", () => {
  it("shortens a wallet address", () => {
    expect(shortAddress("CJgNr76mw4yX4ED6LabDQjKdn64x7d4ySzVDLUgdCX7T")).toBe("CJgN…CX7T");
    expect(shortAddress("short")).toBe("short");
  });

  it("makes initials from the handle, else the address", () => {
    expect(initials("sky", "CJgN")).toBe("SK");
    expect(initials("@a", null)).toBe("A");
    expect(initials(null, "CJgNr76")).toBe("CJ");
    expect(initials(null, null)).toBe("?");
  });
});

describe("profile photo, on device only", () => {
  it("centre-crops any shape to a square", () => {
    expect(coverCrop(4000, 3000)).toEqual({ sx: 500, sy: 0, side: 3000 });
    expect(coverCrop(1080, 1920)).toEqual({ sx: 0, sy: 420, side: 1080 });
    expect(coverCrop(300, 300)).toEqual({ sx: 0, sy: 0, side: 300 });
    expect(() => coverCrop(0, 10)).toThrow();
    expect(AVATAR_SIZE).toBeLessThanOrEqual(512);
  });

  it("only accepts reasonable image files", () => {
    expect(photoProblem({ type: "image/jpeg", size: 2_000_000 })).toBeNull();
    expect(photoProblem({ type: "image/png", size: 10 })).toBeNull();
    expect(photoProblem({ type: "application/pdf", size: 10 })).toMatch(/Choose a photo/);
    expect(photoProblem({ type: "image/svg+xml", size: 10 })).toMatch(/Choose a photo/);
    expect(photoProblem({ type: "image/jpeg", size: 0 })).toMatch(/empty/);
    expect(photoProblem({ type: "image/jpeg", size: MAX_PHOTO_BYTES + 1 })).toMatch(/15 MB/);
  });

  it("only shows our own small JPEG/WebP data URLs, never a remote URL", () => {
    expect(isAvatarDataUrl("data:image/jpeg;base64,/9j/4AAQ")).toBe(true);
    expect(isAvatarDataUrl("data:image/webp;base64,UklGR")).toBe(true);
    expect(isAvatarDataUrl("https://example.com/me.jpg")).toBe(false);
    expect(isAvatarDataUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isAvatarDataUrl(`data:image/jpeg;base64,${"A".repeat(300_000)}`)).toBe(false);
    expect(isAvatarDataUrl(null)).toBe(false);
  });
});

describe("verify once copy", () => {
  it("states the real unverified cap from limits.ts", () => {
    expect(ringgitShort(UNVERIFIED_DAILY_CAP_SEN)).toBe("RM 1,500");
    expect(ringgitShort(20_000n)).toBe("RM 200");
    expect(ringgitShort(1_250n)).toBe("RM 12.50");
    expect(ringgitShort(123_456_789n)).toBe("RM 1,234,567.89");
  });
});
