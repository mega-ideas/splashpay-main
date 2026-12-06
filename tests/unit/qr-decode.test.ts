import { describe, expect, it } from "vitest";
import QRCode from "qrcode";
import { decodeQrPixels, type Pixels } from "@/lib/qr-decode";

// Draw QR codes as RGBA pixels, like a camera frame, without a browser.
function draw(texts: string[], scale = 5, quiet = 4): Pixels {
  const codes = texts.map((t) => QRCode.create(t, { errorCorrectionLevel: "M" }).modules);
  const sizes = codes.map((m) => (m.size + quiet * 2) * scale);
  const width = sizes.reduce((a, b) => a + b, 0);
  const height = Math.max(...sizes);
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  let left = 0;
  codes.forEach((m, k) => {
    for (let r = 0; r < m.size; r++) {
      for (let c = 0; c < m.size; c++) {
        if (!m.get(r, c)) continue;
        for (let dy = 0; dy < scale; dy++) {
          for (let dx = 0; dx < scale; dx++) {
            const x = left + (c + quiet) * scale + dx;
            const y = (r + quiet) * scale + dy;
            const i = (y * width + x) * 4;
            data[i] = data[i + 1] = data[i + 2] = 0;
          }
        }
      }
    }
    left += sizes[k]!;
  });
  return { data, width, height };
}

describe("decodeQrPixels", () => {
  it("reads a table QR", () => {
    expect(decodeQrPixels(draw(["https://splash.example/m/kopi-corner/t/4"]))).toEqual(["https://splash.example/m/kopi-corner/t/4"]);
  });

  it("finds two codes in one frame", () => {
    const found = decodeQrPixels(draw(["https://splash.example/m/kopi-corner/t/4", "solana:EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v?amount=1"]));
    expect(found.sort()).toEqual(["https://splash.example/m/kopi-corner/t/4", "solana:EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v?amount=1"].sort());
  });

  it("finds nothing in a blank frame and leaves the input alone", () => {
    const px = draw(["x"]);
    const blank: Pixels = { data: new Uint8ClampedArray(px.data.length).fill(255), width: px.width, height: px.height };
    expect(decodeQrPixels(blank)).toEqual([]);
    const before = px.data.slice();
    decodeQrPixels(px);
    expect(px.data).toEqual(before);
  });

  it("stops at max", () => {
    expect(decodeQrPixels(draw(["https://splash.example/m/a/t/1", "https://splash.example/m/b/t/2"]), 1)).toHaveLength(1);
  });
});

describe("two codes of the same size", () => {
  const a = "https://splash.example/m/a/t/1";
  const b = "https://splash.example/m/b/t/2";
  it("are both found by scanning the halves", () => {
    expect(decodeQrPixels(draw([a, b])).sort()).toEqual([a, b]);
  });
  it("one region at a time finds each in turn", () => {
    expect(decodeQrPixels(draw([a, b]), 3, ["left"])).toEqual([a]);
    expect(decodeQrPixels(draw([a, b]), 3, ["right"])).toEqual([b]);
  });
});
