import { describe, expect, it } from "vitest";
import { classifyScan } from "@/lib/qr";

describe("classifyScan", () => {
  it("recognises table QR links", () => {
    expect(classifyScan("https://splash.example/m/kopi-corner/t/4")).toEqual({ kind: "menu", path: "/m/kopi-corner/t/4" });
  });
  it("refuses odd paths", () => {
    expect(classifyScan("https://splash.example/m/kopi-corner/t/4/../../admin").kind).toBe("unknown");
    expect(classifyScan("javascript:alert(1)").kind).toBe("unknown");
  });
  it("spots DuitNow EMVCo payloads", () => {
    expect(classifyScan("00020101021126330014A0000006150001010689000202015204581253034585802MY5910KOPI SHOP6005KL63041234").kind).toBe(
      "duitnow",
    );
  });
  it("spots bare Solana addresses", () => {
    expect(classifyScan("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v").kind).toBe("solana-address");
  });
});
