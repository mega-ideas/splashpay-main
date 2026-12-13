import { z } from "zod";
import { handle, json } from "@/server/http";
import { ensureUser, requireWallet } from "@/server/wallet-auth";
import { clientKey, rateLimit } from "@/server/rate-limit";
import { createGoal, listGoals } from "@/server/savings";
import { GOAL_MAX_TARGET_SEN, GOAL_MIN_TARGET_SEN, GOAL_NAME_MAX } from "@/lib/savings";

// Savings goals over the signed-in user's Earn position. Wallet proof
// required, as for /api/prefs. Nothing here moves or holds money: a goal is a
// name and a target, and the balance it tracks stays in the user's wallet.

const New = z.object({
  name: z.string().min(1).max(GOAL_NAME_MAX),
  // Sen, as an integer. A float here would be a bug in the caller.
  targetSen: z.number().int().min(Number(GOAL_MIN_TARGET_SEN)).max(Number(GOAL_MAX_TARGET_SEN)),
});

/** Serialise bigint sen as strings: JSON numbers lose precision at scale. */
function view(r: Awaited<ReturnType<typeof listGoals>>) {
  return {
    earnSen: r.earnSen,
    goals: r.goals.map((g) => ({
      id: g.id,
      name: g.name,
      targetSen: g.targetSen.toString(),
      remainingSen: g.remainingSen.toString(),
      progressBps: g.progressBps,
      reached: g.reached,
      reachedAt: g.reachedAt?.toISOString() ?? null,
    })),
  };
}

export async function GET(req: Request) {
  try {
    const wallet = requireWallet(req);
    rateLimit("read", `${clientKey(req)}:${wallet}:savings`);
    const user = await ensureUser(wallet);
    return json(view(await listGoals(user.id, wallet)));
  } catch (e) {
    return handle(e);
  }
}

export async function POST(req: Request) {
  try {
    const wallet = requireWallet(req);
    rateLimit("read", `${clientKey(req)}:${wallet}:savings`);
    const b = New.parse(await req.json());
    const user = await ensureUser(wallet);
    await createGoal(user.id, b.name, BigInt(b.targetSen));
    return json(view(await listGoals(user.id, wallet)));
  } catch (e) {
    return handle(e);
  }
}
