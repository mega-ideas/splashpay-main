import { listShops } from "@/server/shops-directory";
import { handle, json } from "@/server/http";
import { parseNear } from "@/lib/shops";

/** GET /api/shops?near=<town>: shops that have joined (approved or live), with the true count. */
export async function GET(req: Request) {
  try {
    const near = parseNear(new URL(req.url).searchParams);
    return json(await listShops({ near }));
  } catch (e) {
    return handle(e);
  }
}
