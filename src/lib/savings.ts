// Savings goals: a name and a target laid over the Earn position the user
// already has.
//
// A goal moves no money and holds none. The money sits in Jupiter Lend,
// in the user's own wallet, exactly as Earn leaves it - a goal is a label on
// that balance and a number to aim at. That matters for how this is worded
// as much as how it is built: nothing here may suggest a separate pot, a
// ring-fenced balance, or a product that pays anything of its own.
//
// Money is integers in sen throughout.

/** A person can only keep track of a few at once, and each one costs a row. */
export const MAX_GOALS = 8;
export const GOAL_NAME_MAX = 40;
/** Aiming at less than RM 10 is not a goal, it is a rounding error. */
export const GOAL_MIN_TARGET_SEN = 1_000n;
/** RM 1,000,000. Above this the number stops being meaningful on a phone. */
export const GOAL_MAX_TARGET_SEN = 100_000_000n;

export interface Goal {
  id: string;
  name: string;
  targetSen: bigint;
  reachedAt: Date | null;
}

export interface GoalProgress extends Goal {
  /** The share of this goal covered by the Earn balance, 0-10000 (basis points). */
  progressBps: number;
  /** Sen still to go, floored at zero. */
  remainingSen: bigint;
  reached: boolean;
}

export type NameCheck = { ok: true; name: string } | { ok: false; reason: string };

/** Trim and check a goal's name. Whitespace-only is not a name. */
export function checkGoalName(raw: string): NameCheck {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length === 0) return { ok: false, reason: "Give the goal a name." };
  if (name.length > GOAL_NAME_MAX) return { ok: false, reason: `Keep the name under ${GOAL_NAME_MAX} characters.` };
  return { ok: true, name };
}

export type TargetCheck = { ok: true } | { ok: false; reason: string };

export function checkGoalTarget(targetSen: bigint): TargetCheck {
  if (targetSen < GOAL_MIN_TARGET_SEN) return { ok: false, reason: "Set a target of at least RM 10." };
  if (targetSen > GOAL_MAX_TARGET_SEN) return { ok: false, reason: "That target is larger than Splashz tracks." };
  return { ok: true };
}

/**
 * Progress of every goal against one Earn balance.
 *
 * The goals share that balance rather than dividing it: each one is measured
 * against the whole of what is in Earn, because that is the truth - there is
 * one balance, and the goals are several ways of looking at it. Splitting it
 * between them would imply a separation that does not exist on-chain.
 */
export function goalProgress(goals: Goal[], earnSen: bigint): GoalProgress[] {
  return goals.map((g) => {
    const target = g.targetSen > 0n ? g.targetSen : 1n;
    const covered = earnSen >= g.targetSen;
    // Capped at 100%: a bar past full reads as a bug, not as good news.
    const bps = covered ? 10_000 : Number((earnSen * 10_000n) / target);
    return {
      ...g,
      progressBps: Math.max(0, Math.min(10_000, bps)),
      remainingSen: covered ? 0n : g.targetSen - earnSen,
      reached: covered,
    };
  });
}

/**
 * The line under a goal. Deliberately about the user's own balance, never a
 * promise about growth: Earn's rate is variable and is labelled where it is
 * shown, so a goal must not imply a date it will be reached.
 */
export function goalCaption(g: GoalProgress, money: (sen: bigint) => string): string {
  if (g.reached) return `Reached · ${money(g.targetSen)} in Earn`;
  return `${money(g.remainingSen)} to go of ${money(g.targetSen)}`;
}
