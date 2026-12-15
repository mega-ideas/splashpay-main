import { getSplit } from "@/server/orders";
import { handle, json } from "@/server/http";
import { ApiError } from "@/server/errors";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { featureOn } from "@/server/flags";

const GROUP_ID = /^spl_[a-z0-9]{1,40}$/;

/**
 * How a split is going: the shares and how many are paid.
 *
 * Read by the table's own screen while people scan, so it is polled and
 * carries no wallet proof - it says only what the café's order board already
 * shows anyone standing at the counter, and the share amounts are the ones
 * printed on the QRs themselves.
 */
export async function GET(req: Request, { params }: { params: Promise<{ groupId: string }> }) {
  try {
    if (!featureOn("split")) throw new ApiError(404, "Splitting a bill isn't switched on here yet.");
    const { groupId } = await params;
    if (!GROUP_ID.test(groupId)) throw new ApiError(400, "That isn't a split.");
    rateLimit("verify", `${clientKey(req)}:${groupId}`);
    const split = await getSplit(groupId);
    if (!split) throw new ApiError(404, "That split no longer exists.");
    return json(split);
  } catch (e) {
    return handle(e);
  }
}
