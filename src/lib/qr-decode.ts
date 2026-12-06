// Decode QR codes from pixels with jsQR, for browsers without
// BarcodeDetector (Safari on iPhone) and for photos. jsQR finds one code per
// pass; to find more, the found code is painted over and the image scanned
// again, up to `max` codes.

import jsQR from "jsqr";
import { uniqueCodes } from "@/lib/qr";

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Longest side, in pixels, a frame is scaled down to before decoding. */
export const DECODE_MAX_SIDE = 720;

function blank(px: Pixels, pts: Array<{ x: number; y: number }>) {
  const pad = 4;
  const x0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.x))) - pad);
  const x1 = Math.min(px.width - 1, Math.ceil(Math.max(...pts.map((p) => p.x))) + pad);
  const y0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.y))) - pad);
  const y1 = Math.min(px.height - 1, Math.ceil(Math.max(...pts.map((p) => p.y))) + pad);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = (y * px.width + x) * 4;
      px.data[i] = 255;
      px.data[i + 1] = 255;
      px.data[i + 2] = 255;
      px.data[i + 3] = 255;
    }
  }
}

/** Parts of a frame to scan. Halves overlap, so a code on the middle line is still whole in one. */
export type Region = "full" | "left" | "right" | "top" | "bottom";
export const REGIONS: readonly Region[] = ["full", "left", "right", "top", "bottom"];

function crop(px: Pixels, region: Region): Pixels {
  if (region === "full") return { data: new Uint8ClampedArray(px.data), width: px.width, height: px.height };
  const part = 0.6;
  const w = region === "left" || region === "right" ? Math.round(px.width * part) : px.width;
  const h = region === "top" || region === "bottom" ? Math.round(px.height * part) : px.height;
  const x0 = region === "right" ? px.width - w : 0;
  const y0 = region === "bottom" ? px.height - h : 0;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const from = ((y + y0) * px.width + x0) * 4;
    data.set(px.data.subarray(from, from + w * 4), y * w * 4);
  }
  return { data, width: w, height: h };
}

function decodeRegion(px: Pixels, max: number): string[] {
  const found: string[] = [];
  for (let n = 0; n < max; n++) {
    const code = jsQR(px.data, px.width, px.height, { inversionAttempts: "attemptBoth" });
    if (!code?.data) break;
    found.push(code.data);
    const l = code.location;
    blank(px, [l.topLeftCorner, l.topRightCorner, l.bottomLeftCorner, l.bottomRightCorner]);
  }
  return found;
}

/**
 * Every QR code in an RGBA image (at most `max`). Doesn't change `pixels`.
 * Scans the whole image first; only if that finds nothing (two codes of the
 * same size can confuse the locator) does it scan the halves.
 */
export function decodeQrPixels(pixels: Pixels, max = 3, regions: readonly Region[] = REGIONS): string[] {
  const found: string[] = [];
  for (const region of regions) {
    found.push(...decodeRegion(crop(pixels, region), max));
    const codes = uniqueCodes(found);
    if (codes.length >= max || (region === "full" && codes.length > 0)) return codes.slice(0, max);
  }
  return uniqueCodes(found).slice(0, max);
}

/** Scale a source into a canvas no bigger than DECODE_MAX_SIDE and read its pixels. */
export function pixelsFrom(source: CanvasImageSource, width: number, height: number, canvas?: HTMLCanvasElement): Pixels | null {
  if (!width || !height) return null;
  const scale = Math.min(1, DECODE_MAX_SIDE / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const c = canvas ?? document.createElement("canvas");
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

/**
 * QR codes in the current frame of a playing video. To keep each frame cheap
 * it scans one region per call, taking turns by `frame` number.
 */
export function decodeQrVideoFrame(video: HTMLVideoElement, frame: number, canvas?: HTMLCanvasElement, max = 3): string[] {
  if (video.readyState < 2) return [];
  const px = pixelsFrom(video, video.videoWidth, video.videoHeight, canvas);
  return px ? decodeQrPixels(px, max, [REGIONS[frame % REGIONS.length]!]) : [];
}

/** QR codes in a photo or screenshot the user picked. */
export async function decodeQrImageFile(file: Blob, max = 3): Promise<string[]> {
  const bitmap = await createImageBitmap(file);
  try {
    const px = pixelsFrom(bitmap, bitmap.width, bitmap.height);
    return px ? decodeQrPixels(px, max) : [];
  } finally {
    bitmap.close();
  }
}
