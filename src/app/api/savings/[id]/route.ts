import { z } from "zod";
import { handle, json } from "@/server/http";
import { ensureUser, requireWallet } from "@/server/wallet-auth";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { deleteGoal, renameGoal } from "@/server/savings";
import { GOAL_MAX_TARGET_SEN, GOAL_MIN_TARGET_SEN, GOAL_NAME_MAX } from "@/lib/savings";

// Rename, re-target or remove one goal. Both handlers are scoped to the
// signed-in user inside the query, so an id from another account matches
// nothing rather than leaking that it exists. Removing a goal removes a
// label: the money stays in Earn, in the user's own wallet.

const Patch = z.object({
  name: z.string().min(1).max(GOAL_NAME_MAX),
  targetSen: z.number().int().min(Number(GOAL_MIN_TARGET_SEN)).max(Number(GOAL_MAX_TARGET_SEN)).optional(),
});

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const wallet = requireWallet(req);
    rateLimit("read", `${clientKey(req)}:${wallet}:savings`);
    const { id } = await ctx.params;
    const b = Patch.parse(await req.json());
    const user = await ensureUser(wallet);
    await renameGoal(user.id, id, b.name, b.targetSen === undefined ? undefined : BigInt(b.targetSen));
    return json({ ok: true });
  } catch (e) {
    return handle(e);
  }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const wallet = requireWallet(req);
    rateLimit("read", `${clientKey(req)}:${wallet}:savings`);
    const { id } = await ctx.params;
    const user = await ensureUser(wallet);
    await deleteGoal(user.id, id);
    return json({ ok: true });
  } catch (e) {
    return handle(e);
  }
}
