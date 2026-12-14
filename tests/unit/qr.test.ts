import { describe, expect, it } from "vitest";
import { classifyScan, parseLocalQrNetwork, parseMenuPath, payRequestUrl, scanDestination, uniqueCodes } from "@/lib/qr";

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
    expect(classifyScan("00020101021126330014A0000006150001010689000202015204581253034585802MY5910KOPI SHOP6005KL63041234")).toEqual({
      kind: "local-qr",
      network: "duitnow",
    });
  });
  it("spots the other national bank QRs in the region", () => {
    const emv = (id: string) => `00020101021126${String(id.length + 4).padStart(2, "0")}00${String(id.length).padStart(2, "0")}${id}5204581253033605802XX6304ABCD`;
    expect(classifyScan(emv("ID.CO.QRIS.WWW"))).toEqual({ kind: "local-qr", network: "qris" });
    expect(classifyScan(emv("A000000677010111"))).toEqual({ kind: "local-qr", network: "promptpay" });
    expect(classifyScan(emv("A000000677010112"))).toEqual({ kind: "local-qr", network: "promptpay" });
    expect(classifyScan(emv("com.p2pqrpay"))).toEqual({ kind: "local-qr", network: "qrph" });
    expect(classifyScan(emv("PH.PPMI.P2M"))).toEqual({ kind: "local-qr", network: "qrph" });
    expect(classifyScan(emv("SG.PAYNOW"))).toEqual({ kind: "local-qr", network: "paynow" });
    expect(classifyScan(emv("A000000727"))).toEqual({ kind: "local-qr", network: "vietqr" });
  });
  it("only reads network ids inside an EMVCo payload", () => {
    expect(classifyScan("hello ID.CO.QRIS").kind).toBe("unknown");
    expect(classifyScan("000201010211265400ZZ.UNKNOWN.NET6304ABCD").kind).toBe("unknown");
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
    expect(scanDestination({ kind: "local-qr", network: "duitnow" })).toBe("/scan/duitnow");
    expect(scanDestination({ kind: "local-qr", network: "qris" })).toBe("/scan/local/qris");
    expect(scanDestination({ kind: "solana-pay", request: "transfer" })).toBe("/scan/solana-pay?request=transfer");
    expect(scanDestination({ kind: "solana-address", address: "x" })).toBe("/scan/solana-pay?request=address");
    expect(scanDestination({ kind: "unknown" })).toBeNull();
  });
});

describe("parseLocalQrNetwork", () => {
  it("accepts known networks only", () => {
    expect(parseLocalQrNetwork("qris")).toBe("qris");
    expect(parseLocalQrNetwork("QRIS")).toBeNull();
    expect(parseLocalQrNetwork("../me")).toBeNull();
    expect(parseLocalQrNetwork(null)).toBeNull();
  });
});

describe("uniqueCodes", () => {
  it("drops blanks and repeats, keeps order", () => {
    expect(uniqueCodes([" a", "b", "a", "", "b "])).toEqual(["a", "b"]);
  });
});

describe("payRequestUrl", () => {
  it("is a solana: link holding the plain absolute URL", () => {
    // Solana Pay v1.1: the link is URL-encoded only when it carries query
    // parameters. This one never does, so encoding it would only make the
    // code denser to scan for nothing.
    expect(payRequestUrl("https://pay.example", "ord_abc123")).toBe("solana:https://pay.example/api/pay/ord_abc123");
    expect(payRequestUrl("https://pay.example", "ord_abc123")).not.toContain("%3A");
  });

  it("doesn't double the slash when the origin carries one", () => {
    expect(payRequestUrl("https://pay.example/", "ord_1")).toBe("solana:https://pay.example/api/pay/ord_1");
  });

  it("round-trips: what it writes is a link a wallet can read back", () => {
    const link = payRequestUrl("https://pay.example", "ord_1");
    const url = decodeURIComponent(link.slice("solana:".length));
    expect(new URL(url).protocol).toBe("https:");
    expect(new URL(url).pathname).toBe("/api/pay/ord_1");
  });
});
