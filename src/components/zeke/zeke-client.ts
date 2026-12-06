"use client";

import { WALLET_PROOF_HEADER } from "@/lib/wallet-proof";

// Browser helpers for Zeke: multipart posts with the wallet proof, and
// shrinking phone photos before upload (the server takes up to 4 MB).

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_EDGE = 1800;

export interface ClientCaps {
  voice: "ready" | "no-key" | "off";
  upload: "ready" | "no-key" | "off";
  capSen: string;
}

export async function proofForm<T>(url: string, proof: string, form: FormData): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { [WALLET_PROOF_HEADER]: proof }, body: form, cache: "no-store" });
  const data = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(data.error ?? `Request failed (${r.status})`);
  return data;
}

/**
 * The signed-in wallet's open drafts, and drafts it signed that Solana hasn't
 * confirmed yet, to show again after a reload. Quiet on any failure (empty
 * lists): restoring is a convenience, and a stale proof is left for the next
 * real request to replace.
 */
export async function fetchOpenDrafts<T>(proof: string): Promise<{ items: T[]; sending: T[] }> {
  try {
    const r = await fetch("/api/zeke/drafts", { headers: { [WALLET_PROOF_HEADER]: proof }, cache: "no-store" });
    if (!r.ok) return { items: [], sending: [] };
    const data = (await r.json()) as { items?: T[]; sending?: T[] };
    return { items: Array.isArray(data.items) ? data.items : [], sending: Array.isArray(data.sending) ? data.sending : [] };
  } catch {
    return { items: [], sending: [] };
  }
}

/** The saved chat (latest 50, oldest first). Quiet on failure, like the drafts. */
export async function fetchChat<T>(proof: string): Promise<T[]> {
  try {
    const r = await fetch("/api/zeke/messages", { headers: { [WALLET_PROOF_HEADER]: proof }, cache: "no-store" });
    if (!r.ok) return [];
    const data = (await r.json()) as { items?: T[] };
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

/** Delete the saved chat. Drafts and payments stay. */
export async function clearChat(proof: string): Promise<void> {
  const r = await fetch("/api/zeke/messages", { method: "DELETE", headers: { [WALLET_PROOF_HEADER]: proof }, cache: "no-store" });
  if (!r.ok) {
    const data = (await r.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? `Request failed (${r.status})`);
  }
}

/** The How Zeke works sheet asks the chat to clear itself with this event. */
export const CLEAR_CHAT_EVENT = "zeke:clear-chat";

/** Re-encode big photos as JPEG at most 1800 px on the long edge. PDFs pass through. */
export async function prepareUpload(file: File): Promise<Blob> {
  if (file.type === "application/pdf") {
    if (file.size > MAX_UPLOAD_BYTES) throw new Error("That PDF is over 4 MB.");
    return file;
  }
  if (!file.type.startsWith("image/")) throw new Error("Zeke reads photos and PDF files.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    if (file.size <= MAX_UPLOAD_BYTES) return file;
    throw new Error("Zeke couldn't open that photo. Try a screenshot instead.");
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= MAX_UPLOAD_BYTES && /^image\/(jpeg|png|webp)$/.test(file.type)) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.85));
  if (!blob || blob.size > MAX_UPLOAD_BYTES) throw new Error("That photo is too big. Try a screenshot instead.");
  return blob;
}

const RECORDER_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/ogg"];

export function pickRecorderType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return RECORDER_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
}
