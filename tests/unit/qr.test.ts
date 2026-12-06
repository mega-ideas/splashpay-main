import { describe, expect, it } from "vitest";
import { classifyScan, parseMenuPath, scanDestination, uniqueCodes } from "@/lib/qr";

describe("classifyScan", () => {
  it("recognises table QR links", () => {
    expect(classifyScan("https://splash.example/m/kopi-corner/t/4")).toEqual({ kind: "menu", path: "/m/kopi-corner/t/4" });
    expect(parseMenuPath("/m/kopi-corner/t/4")).toEqual({ shop: "kopi-corner", table: "4" });
    expect(parseMenuPath("/m/kopi-corner/t/4/x")).toBeNull();
  });
  it("recognises takeaway QR links", () => {
    expect(classifyScan("https://splash.example/m/kopi-corner/t/takeaway")).toEqual({ kind: "menu", path: "/m/kopi-corner/t/takeaway" });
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
  it("spots Solana Pay transfer and transaction requests", () => {
    expect(classifyScan("solana:EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v?amount=1.5&label=Kopi")).toEqual({ kind: "solana-pay", request: "transfer" });
    expect(classifyScan("solana:EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v")).toEqual({ kind: "solana-pay", request: "transfer" });
    expect(classifyScan("solana:https%3A%2F%2Fpay.example%2Ftx%3Fid%3D1")).toEqual({ kind: "solana-pay", request: "transaction" });
    expect(classifyScan("SOLANA:https://pay.example/tx")).toEqual({ kind: "solana-pay", request: "transaction" });
  });
  it("refuses broken Solana Pay links", () => {
    expect(classifyScan("solana:not-an-address").kind).toBe("unknown");
    expect(classifyScan("solana:%E0%A4%A").kind).toBe("unknown");
  });
});

describe("scanDestination", () => {
  it("routes each kind, never to another site", () => {
    expect(scanDestination(classifyScan("https://evil.example/m/kopi-corner/t/4"))).toBe("/m/kopi-corner/t/4");
    expect(scanDestination({ kind: "duitnow" })).toBe("/scan/duitnow");
    expect(scanDestination({ kind: "solana-pay", request: "transfer" })).toBe("/scan/solana-pay?request=transfer");
    expect(scanDestination({ kind: "solana-address", address: "x" })).toBe("/scan/solana-pay?request=address");
    expect(scanDestination({ kind: "unknown" })).toBeNull();
  });
});

describe("uniqueCodes", () => {
  it("drops blanks and repeats, keeps order", () => {
    expect(uniqueCodes([" a", "b", "a", "", "b "])).toEqual(["a", "b"]);
  });
});
