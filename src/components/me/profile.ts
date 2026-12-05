// Pure helpers for Me and Change photo. No browser APIs here, so the unit
// tests (tests/unit/me.test.ts) can run them in Node.

/** localStorage keys. Everything here stays on this device. */
export const CRYPTO_DETAILS_KEY = "splash-crypto-details";
export const AVATAR_KEY = "splash-avatar";

/** Side of the stored square photo, in pixels. */
export const AVATAR_SIZE = 256;
/** Refuse files bigger than this before decoding them. */
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
/** The stored data URL must stay well inside localStorage's quota. */
export const MAX_AVATAR_CHARS = 200_000;

export type CryptoDetails = "simple" | "crypto";

/** Anything but an explicit "crypto" means the simple view (the default). */
export function parseCryptoDetails(v: string | null | undefined): CryptoDetails {
  return v === "crypto" ? "crypto" : "simple";
}

/** "7GkF…pQ2x" */
export function shortAddress(address: string): string {
  return address.length > 10 ? `${address.slice(0, 4)}…${address.slice(-4)}` : address;
}

/** One or two letters for the avatar circle. */
export function initials(handle: string | null | undefined, address: string | null | undefined): string {
  const h = (handle ?? "").replace(/^@/, "").replace(/[^a-z0-9]/gi, "");
  if (h) return h.slice(0, 2).toUpperCase();
  const a = (address ?? "").replace(/[^a-z0-9]/gi, "");
  return a ? a.slice(0, 2).toUpperCase() : "?";
}

/** Centre square crop of a w×h image: the source rectangle to draw. */
export function coverCrop(width: number, height: number): { sx: number; sy: number; side: number } {
  if (!(width > 0) || !(height > 0)) throw new Error("bad image size");
  const side = Math.min(width, height);
  return { sx: Math.floor((width - side) / 2), sy: Math.floor((height - side) / 2), side };
}

/** Why a picked file can't be used, or null if it's fine to decode. */
export function photoProblem(file: { type: string; size: number }): string | null {
  if (!/^image\/(jpeg|png|webp|gif|heic|heif|avif)$/i.test(file.type)) return "Choose a photo (JPEG, PNG, WebP or HEIC).";
  if (file.size <= 0) return "That file is empty.";
  if (file.size > MAX_PHOTO_BYTES) return "That photo is over 15 MB. Choose a smaller one.";
  return null;
}

/** Only our own downscaled JPEG/WebP data URLs are ever shown as the avatar. */
export function isAvatarDataUrl(v: string | null | undefined): v is string {
  return typeof v === "string" && v.length <= MAX_AVATAR_CHARS && /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v);
}

/** "RM 1,500" for whole ringgit, "RM 12.50" otherwise (limits copy). */
export function ringgitShort(sen: bigint): string {
  const abs = sen < 0n ? -sen : sen;
  const whole = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const cents = abs % 100n;
  return `${sen < 0n ? "-" : ""}RM ${whole}${cents === 0n ? "" : `.${cents.toString().padStart(2, "0")}`}`;
}
