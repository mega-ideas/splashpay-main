import "server-only";
import { z } from "zod";
import { serverEnv } from "@/server/env";
import { ApiError } from "@/server/errors";
import { NOT_SET_UP, zekeCaps } from "@/server/zeke/config";

// Speech to text for Zeke (spec 5.7d), English, Malay and Indonesian. The
// transcript is
// only ever text: it goes through the same rule-based parser as typing, and a
// draft still needs the person to approve and sign.
//
// OpenAI Audio API, POST /v1/audio/transcriptions, model "gpt-transcribe"
// (checked against OpenAI's speech-to-text guide, 5 Dec 2026: it replaces the
// gpt-4o-*-transcribe and whisper-1 models, takes `languages[]` instead of
// `language`, and `keywords[]` as spelling hints).

export const OPENAI_TRANSCRIBE_URL = "https://api.openai.com/v1/audio/transcriptions";
export const TRANSCRIBE_MODEL = "gpt-transcribe";
export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
const MIN_AUDIO_BYTES = 1_000;

/** Recorder MIME type (codec parameters stripped) -> file extension OpenAI accepts. */
export const AUDIO_TYPES: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "mp4",
  "audio/m4a": "m4a",
  "audio/x-m4a": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/flac": "flac",
};

const Reply = z.object({ text: z.string() });

export function audioExtension(type: string): string | null {
  return AUDIO_TYPES[type.split(";")[0]!.trim().toLowerCase()] ?? null;
}

export async function transcribe(audio: Blob): Promise<string> {
  const caps = zekeCaps();
  if (caps.voice === "off") throw new ApiError(503, "Voice is off on this server.");
  const key = serverEnv().OPENAI_API_KEY;
  if (!key) throw new ApiError(503, NOT_SET_UP);

  const ext = audioExtension(audio.type);
  if (!ext) throw new ApiError(415, "That recording format isn't supported.");
  if (audio.size > MAX_AUDIO_BYTES) throw new ApiError(413, "That recording is too long. Keep it under 30 seconds.");
  if (audio.size < MIN_AUDIO_BYTES) throw new ApiError(400, "Zeke didn't hear anything. Try again.");

  const form = new FormData();
  form.append("file", audio, `zeke.${ext}`);
  form.append("model", TRANSCRIBE_MODEL);
  // Malay and Indonesian are close enough that the model will otherwise
  // label one as the other; listing both lets it pick, and the transcript is
  // read by the same parser either way.
  form.append("languages[]", "en");
  form.append("languages[]", "ms");
  form.append("languages[]", "id");
  form.append("prompt", "Someone in Malaysia or Indonesia asking to pay or send money in ringgit, in English, Bahasa Melayu, Bahasa Indonesia or a mix.");
  for (const k of ["RM", "ringgit", "sen", "bayar", "hantar", "kirim", "kepada", "uang", "Zeke"]) form.append("keywords[]", k);

  let r: Response;
  try {
    r = await fetch(OPENAI_TRANSCRIBE_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new ApiError(502, "Transcription didn't answer. Try again, or type it.");
  }
  if (!r.ok) {
    console.error("[zeke] transcription failed", r.status);
    if (r.status === 401 || r.status === 403) throw new ApiError(503, "Voice isn't working on this server right now. Type it instead.");
    if (r.status === 429) throw new ApiError(503, "Voice is busy right now. Try again in a minute, or type it.");
    throw new ApiError(502, "Zeke couldn't hear that. Try again, or type it.");
  }
  const body = Reply.safeParse(await r.json().catch(() => null));
  if (!body.success) throw new ApiError(502, "Zeke couldn't hear that. Try again, or type it.");
  const text = body.data.text.replace(/\s+/g, " ").trim();
  if (!text) throw new ApiError(422, "Zeke didn't catch any words. Try again.");
  return text.slice(0, 500);
}
