import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { savingsGoals } from "@/server/db/schema";
import { ApiError } from "@/server/errors";
import { getFx } from "@/server/coingecko";
import { earnPosition } from "@/server/lend";
import { tokenBySymbol } from "@/lib/solana/tokens";
import { publicConfig } from "@/lib/config";
import { RATE_SCALE } from "@/lib/money";
import {
  GOAL_MAX_TARGET_SEN,
  MAX_GOALS,
  checkGoalName,
  checkGoalTarget,
  goalProgress,
  type Goal,
  type GoalProgress,
} from "@/lib/savings";

// Savings goals over the user's real Earn position.
//
// Nothing in this file moves money, and nothing in it can: there is no
// transaction builder here and no key. A goal is a row with a name and a
// target; the balance it is measured against is read live from Jupiter Lend,
// where it sits in the user's own wallet. Deleting a goal deletes a label,
// never a balance - which is why delete needs no confirmation of the kind a
// withdrawal would.

/** USDC base units to sen, at today's rate. Integers the whole way. */
function usdcBaseToSen(base: bigint, myrPerUsdc: bigint, decimals: number): bigint {
  return (base * myrPerUsdc * 100n) / (10n ** BigInt(decimals) * RATE_SCALE);
}

/**
 * What the user has in Earn right now, in sen. Zero when Earn is off (judge
 * mode) or the position cannot be read - a goal still shows, it just shows
 * no progress, which is honest rather than a guess.
 */
export async function earnBalanceSen(owner: string): Promise<bigint> {
  const usdc = tokenBySymbol(publicConfig.cluster, "USDC");
  if (!usdc) return 0n;
  try {
    const [pos, fx] = await Promise.all([earnPosition(owner), getFx()]);
    return usdcBaseToSen(BigInt(pos.underlyingBase), fx.myrPerUsdc, usdc.decimals);
  } catch {
    return 0n;
  }
}

function toGoal(r: typeof savingsGoals.$inferSelect): Goal {
  return { id: r.id, name: r.name, targetSen: r.targetSen, reachedAt: r.reachedAt };
}

/**
 * Every goal with its progress against the live Earn balance. Also stamps
 * `reachedAt` the first time a goal is covered, so "reached" survives the
 * balance later dropping below the target - the user did get there.
 */
export async function listGoals(userId: string, owner: string | null): Promise<{ earnSen: string; goals: GoalProgress[] }> {
  const db = await getDb();
  const rows = await db.select().from(savingsGoals).where(eq(savingsGoals.userId, userId)).orderBy(asc(savingsGoals.createdAt));
  const earnSen = owner ? await earnBalanceSen(owner) : 0n;
  const progress = goalProgress(rows.map(toGoal), earnSen);

  const newlyReached = progress.filter((g) => g.reached && !g.reachedAt);
  if (newlyReached.length > 0) {
    const at = new Date();
    for (const g of newlyReached) {
      await db.update(savingsGoals).set({ reachedAt: at }).where(eq(savingsGoals.id, g.id));
      g.reachedAt = at;
    }
  }
  return { earnSen: earnSen.toString(), goals: progress };
}

export async function createGoal(userId: string, rawName: string, targetSen: bigint): Promise<Goal> {
  const name = checkGoalName(rawName);
  if (!name.ok) throw new ApiError(400, name.reason);
  const target = checkGoalTarget(targetSen);
  if (!target.ok) throw new ApiError(400, target.reason);

  const db = await getDb();
  const existing = await db.select({ id: savingsGoals.id }).from(savingsGoals).where(eq(savingsGoals.userId, userId));
  if (existing.length >= MAX_GOALS) throw new ApiError(409, `You can keep ${MAX_GOALS} goals at a time. Remove one to add another.`);

  const row = { id: randomUUID(), userId, name: name.name, targetSen, reachedAt: null };
  await db.insert(savingsGoals).values(row);
  return toGoal({ ...row, createdAt: new Date() });
}

export async function renameGoal(userId: string, id: string, rawName: string, targetSen?: bigint): Promise<void> {
  const name = checkGoalName(rawName);
  if (!name.ok) throw new ApiError(400, name.reason);
  const patch: { name: string; targetSen?: bigint } = { name: name.name };
  if (targetSen !== undefined) {
    const target = checkGoalTarget(targetSen);
    if (!target.ok) throw new ApiError(400, target.reason);
    patch.targetSen = targetSen;
  }
  const db = await getDb();
  // Scoped to the owner: a goal id from another account matches nothing.
  const done = await db
    .update(savingsGoals)
    .set(patch)
    .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
    .returning({ id: savingsGoals.id });
  if (done.length === 0) throw new ApiError(404, "That goal isn't there any more.");
}

/** Remove a goal. The label goes; the money in Earn is untouched. */
export async function deleteGoal(userId: string, id: string): Promise<void> {
  const db = await getDb();
  const done = await db
    .delete(savingsGoals)
    .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
    .returning({ id: savingsGoals.id });
  if (done.length === 0) throw new ApiError(404, "That goal isn't there any more.");
}

export { GOAL_MAX_TARGET_SEN };
