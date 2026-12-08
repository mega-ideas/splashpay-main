import { describe, expect, it } from "vitest";
import { opensMenu } from "@/server/shop-status";

describe("which shops' table QRs open a menu", () => {
  it("opens listed shops only", () => {
    expect(opensMenu({ status: "live", isDemo: false })).toBe(true);
    expect(opensMenu({ status: "approved", isDemo: false })).toBe(true);
    expect(opensMenu({ status: "pending", isDemo: false })).toBe(false);
    expect(opensMenu({ status: "rejected", isDemo: false })).toBe(false);
    expect(opensMenu({ status: "", isDemo: false })).toBe(false);
  });

  it("opens the demo shop while pending, never once rejected", () => {
    expect(opensMenu({ status: "pending", isDemo: true })).toBe(true);
    expect(opensMenu({ status: "rejected", isDemo: true })).toBe(false);
  });
});
