import { z } from "zod";
import { handle, json } from "@/server/http";
import { requireWallet } from "@/server/wallet-auth";
import { assertZekeOn } from "@/server/zeke/config";
import { rateLimit } from "@/server/zeke/rate-limit";
import { createDraft } from "@/server/zeke/drafts";
import { HANDLE_RE } from "@/lib/handles";

const Body = z.discriminatedUnion("source", [
  z.object({ source: z.enum(["typed", "voice"]), text: z.string().min(1).max(500) }).strict(),
  // Fields the person picked from an uploaded bill (never the model's choice).
  // `lang` is the language the person last wrote in, for Zeke's reply.
  z.object({ source: z.literal("upload"), to: z.string().regex(HANDLE_RE), amountSen: z.string().regex(/^\d{1,9}$/), lang: z.enum(["en", "ms", "id"]).optional() }).strict(),
]);

// Turn a request into a draft (or a refusal with the reason). Drafts only:
// the screen opens the approve sheet and the person signs the send.
export async function POST(req: Request) {
  try {
    assertZekeOn();
    const wallet = requireWallet(req);
    rateLimit("draft", wallet);
    const b = Body.parse(await req.json());
    const r = await createDraft(wallet, b.source === "upload" ? { source: "upload", to: b.to, amountSen: BigInt(b.amountSen), lang: b.lang } : b);
    return json(r, { status: r.status === "draft" ? 201 : 200 });
  } catch (e) {
    return handle(e);
  }
}
