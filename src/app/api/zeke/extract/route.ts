import { handle, json } from "@/server/http";
import { ApiError } from "@/server/errors";
import { requireWallet } from "@/server/wallet-auth";
import { listContacts } from "@/server/contacts";
import { assertZekeOn } from "@/server/zeke/config";
import { rateLimit } from "@/server/zeke/rate-limit";
import { MAX_UPLOAD_BYTES, extractFromFile } from "@/server/zeke/extract";
import { publicConfig } from "@/lib/config";
import { matchPeople } from "@/lib/zeke/draft";
import { zekeCapSen } from "@/lib/zeke/parse";

// Bill photo or PDF (multipart field "file") -> candidate fields. Nothing is
// drafted here: the person picks a saved person and an amount, and the screen
// asks /api/zeke/draft, where the same rules apply.
export async function POST(req: Request) {
  try {
    assertZekeOn();
    const wallet = requireWallet(req);
    const length = Number(req.headers.get("content-length") ?? "0");
    if (length > MAX_UPLOAD_BYTES + 64_000) throw new ApiError(413, "That file is over 4 MB. Try a smaller photo.");
    rateLimit("extract", wallet);
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof Blob)) throw new ApiError(400, "No file received.");
    if (file.size > MAX_UPLOAD_BYTES) throw new ApiError(413, "That file is over 4 MB. Try a smaller photo.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const outcome = await extractFromFile(bytes, file.type, zekeCapSen(publicConfig.cluster));
    if (outcome.status !== "ok") return json(outcome);
    const contacts = await listContacts(wallet, true);
    return json({
      status: "ok",
      people: matchPeople(outcome.candidates.names, contacts),
      amounts: outcome.candidates.amounts,
      dates: outcome.candidates.dates,
      addresses: outcome.candidates.addresses,
    });
  } catch (e) {
    return handle(e);
  }
}
