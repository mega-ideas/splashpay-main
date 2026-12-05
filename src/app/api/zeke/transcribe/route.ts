import { handle, json } from "@/server/http";
import { ApiError } from "@/server/errors";
import { requireWallet } from "@/server/wallet-auth";
import { assertZekeOn } from "@/server/zeke/config";
import { rateLimit } from "@/server/zeke/rate-limit";
import { MAX_AUDIO_BYTES, transcribe } from "@/server/zeke/transcribe";

// Speech -> transcript (multipart field "audio"). The transcript then goes
// through the same parser as typing; the screen asks for a draft with it.
export async function POST(req: Request) {
  try {
    assertZekeOn();
    const wallet = requireWallet(req);
    const length = Number(req.headers.get("content-length") ?? "0");
    if (length > MAX_AUDIO_BYTES + 64_000) throw new ApiError(413, "That recording is too long. Keep it under 30 seconds.");
    rateLimit("transcribe", wallet);
    const form = await req.formData().catch(() => null);
    const audio = form?.get("audio");
    if (!(audio instanceof Blob)) throw new ApiError(400, "No recording received.");
    const transcript = await transcribe(audio);
    return json({ transcript });
  } catch (e) {
    return handle(e);
  }
}
