import { ZodError } from "zod";
import { handle, json } from "@/server/http";
import { ApiError } from "@/server/errors";
import { requireWallet } from "@/server/wallet-auth";
import { getMyShop, submitApplication } from "@/server/shop-applications";
import { applicationSchema, firstProblem } from "@/lib/shop-applications";

// Business set-up: the signed-in owner's application and the wallets they may
// be paid into. Needs the x-wallet-proof header. Collects no personal ID.

export async function GET(req: Request) {
  try {
    const wallet = requireWallet(req);
    return json(await getMyShop(wallet));
  } catch (e) {
    return handle(e);
  }
}

export async function POST(req: Request) {
  try {
    // The application names the wallet the shop is paid into: a recent proof.
    const wallet = requireWallet(req, { fresh: true });
    let input;
    try {
      input = applicationSchema.parse(await req.json());
    } catch (e) {
      if (e instanceof ZodError) throw new ApiError(400, firstProblem(e));
      throw new ApiError(400, "Bad request.");
    }
    const application = await submitApplication(wallet, input);
    return json({ application }, { status: 201 });
  } catch (e) {
    return handle(e);
  }
}
