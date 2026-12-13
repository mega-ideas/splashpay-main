/**
 * Save & Win: the economics, as pure functions.
 *
 * Source: "Splashz / Complete product strategy and Save & Win", 13 Dec 2026,
 * part III (pages 19-26). Every rule below comes from that paper, and where
 * the paper leaves something open this file says so rather than inventing a
 * number.
 *
 * Save & Win is a PROTOTYPE. The paper's own launch gate (p26) reads: if the
 * legal status is unresolved, offer ordinary approved pro-rata Earn and "a
 * clearly labeled no-money prototype only". So nothing here moves money, no
 * vault is deployed, and the screens are behind `publicConfig.saveWin`, which
 * is off unless NEXT_PUBLIC_SAVE_WIN_ENABLED is "true". These functions model
 * the programme; they do not run it.
 *
 * Money is integers in cents throughout, never floats (CLAUDE.md). Rates are
 * basis points. Every division floors: a rounding residual is never invented
 * in a user's favour, and where it falls is a published rule, not an accident.
 */

/** 60% of positive distributable yield to every saver (p22). */
export const SAVERS_BPS = 6000;
/** 30% funds the additional rewards. */
export const REWARDS_BPS = 3000;
/** 5% protocol fee. */
export const PROTOCOL_BPS = 500;
/** 5% ring-fenced reserve. A buffer, never a guarantee (p26). */
export const RESERVE_BPS = 500;

export type ProgramId = "daily" | "weekly" | "monthly";

export interface Program {
  id: ProgramId;
  label: string;
  /** Minimum contribution, in cents. Founder proposals, not optimal values (p19). */
  minCents: number;
  /** Length of one cycle in days. */
  days: number;
  /** The paper's launch sequence: standard Earn, then weekly, monthly, daily. */
  status: "pilot" | "later";
}

export const PROGRAMS: readonly Program[] = [
  { id: "daily", label: "Daily", minCents: 50_00, days: 1, status: "later" },
  { id: "weekly", label: "Weekly", minCents: 200_00, days: 7, status: "pilot" },
  { id: "monthly", label: "Monthly", minCents: 1_000_00, days: 30, status: "later" },
];

export const programById = (id: ProgramId): Program => PROGRAMS.find((p) => p.id === id)!;

/**
 * Gross yield over a period: TVL x ((1 + APY)^(days/365) - 1), per p21.
 *
 * Floors to whole cents. A 30-day month is a modelling approximation, not a
 * calendar month, and the paper says so; production must use realised net
 * yield after strategy expenses, losses and liabilities, not this.
 */
export function periodYieldCents(tvlCents: number, apyBps: number, days: number): number {
  if (tvlCents <= 0 || apyBps <= 0 || days <= 0) return 0;
  const growth = (1 + apyBps / 10_000) ** (days / 365) - 1;
  return Math.floor(tvlCents * growth);
}

export interface Waterfall {
  /** Shared proportionally with every saver, by time-weighted balance. */
  saversCents: number;
  /** Funds this cycle's additional rewards. */
  rewardsCents: number;
  protocolCents: number;
  /** Takes the rounding residual, by the published rule below. */
  reserveCents: number;
}

/**
 * The 60/30/5/5 waterfall (p22).
 *
 * No positive surplus means no distribution and no fee - the guardrail on the
 * same page. A negative or zero input returns all zeros rather than throwing,
 * because a bad cycle is an ordinary outcome, not an error.
 *
 * Flooring four shares leaves up to 3 cents unallocated. Those cents go to the
 * ring-fenced reserve: it is the one bucket that is neither a user's money nor
 * the protocol's revenue, so a residual sitting there is the least surprising
 * place for it, and it is disclosed on the screen.
 */
export function waterfall(netYieldCents: number): Waterfall {
  if (netYieldCents <= 0) return { saversCents: 0, rewardsCents: 0, protocolCents: 0, reserveCents: 0 };
  const saversCents = Math.floor((netYieldCents * SAVERS_BPS) / 10_000);
  const rewardsCents = Math.floor((netYieldCents * REWARDS_BPS) / 10_000);
  const protocolCents = Math.floor((netYieldCents * PROTOCOL_BPS) / 10_000);
  const reserveCents = netYieldCents - saversCents - rewardsCents - protocolCents;
  return { saversCents, rewardsCents, protocolCents, reserveCents };
}

export interface RewardTier {
  /** How many savers receive an additional reward this cycle. 0 means no draw. */
  recipients: number;
  /**
   * How the reward budget splits, in basis points, largest first. Null where
   * the paper says the tier still needs sizing and cost review (p23): we do
   * not publish a split we have not decided.
   */
  splitBps: readonly number[] | null;
  /** Shown on screen so the rule is never a surprise. */
  note: string;
}

/**
 * How many recipients, and how the budget divides (p23).
 *
 * Under $100 there is no draw: the budget carries forward, and whose it is on
 * carry-forward is disclosed on the screen. The paper fixes the splits for the
 * first three live tiers and explicitly leaves the two largest for "review tier
 * sizing and costs", so those return a recipient count and no split.
 */
export function rewardTier(budgetCents: number): RewardTier {
  if (budgetCents < 100_00) {
    return { recipients: 0, splitBps: null, note: "Under $100: no draw this cycle, the budget carries forward." };
  }
  if (budgetCents < 250_00) {
    return { recipients: 3, splitBps: [5000, 3000, 2000], note: "50% / 30% / 20%." };
  }
  if (budgetCents < 1_000_00) {
    return { recipients: 5, splitBps: [4000, 2000, 1500, 1500, 1000], note: "40% / 20% / 15% / 15% / 10%." };
  }
  if (budgetCents < 5_000_00) {
    return {
      recipients: 10,
      splitBps: [4000, 1000, 1000, 1000, 1000, 400, 400, 400, 400, 400],
      note: "One at 40%, four at 10%, five at 4%.",
    };
  }
  if (budgetCents < 20_000_00) {
    return { recipients: 20, splitBps: null, note: "Up to 20 recipients. Tier sizing and costs are still under review." };
  }
  return { recipients: 50, splitBps: null, note: "Up to 50 recipients. Distribution and costs are still under review." };
}

/**
 * The individual rewards for a cycle, largest first, in cents.
 *
 * Empty when there is no draw or the tier's split is not yet decided. Flooring
 * each share can leave a residual; it joins the next cycle's budget rather than
 * quietly becoming revenue (p23).
 */
export function rewardsCents(budgetCents: number): { awards: number[]; carryForwardCents: number } {
  const tier = rewardTier(budgetCents);
  if (!tier.splitBps || budgetCents <= 0) return { awards: [], carryForwardCents: Math.max(0, budgetCents) };
  const awards = tier.splitBps.map((bps) => Math.floor((budgetCents * bps) / 10_000));
  const paid = awards.reduce((a, b) => a + b, 0);
  return { awards, carryForwardCents: budgetCents - paid };
}

/**
 * Time-weighted balance (p24): a dollar held for the whole cycle counts once;
 * the same dollar held half the cycle counts half.
 *
 * This is what stops a balance dropped in minutes before the cut-off from
 * counting as much as one that sat there all week. Held time above the cycle
 * length is capped, so an older deposit never counts more than a full cycle.
 */
export function timeWeight(amountCents: number, heldSeconds: number, cycleSeconds: number): number {
  if (amountCents <= 0 || heldSeconds <= 0 || cycleSeconds <= 0) return 0;
  const held = Math.min(heldSeconds, cycleSeconds);
  return Math.floor((amountCents * held) / cycleSeconds);
}

/**
 * One saver's share of the ordinary 60%, by time-weighted balance.
 *
 * Payable from positive realised net yield whatever the draw does: being
 * selected is not a condition, and winning carries no penalty (p22, p24).
 */
export function saverShareCents(weight: number, totalWeight: number, saversPoolCents: number): number {
  if (weight <= 0 || totalWeight <= 0 || saversPoolCents <= 0) return 0;
  if (weight > totalWeight) return 0; // A weight larger than the pool's is a bug upstream, not a windfall.
  return Math.floor((saversPoolCents * weight) / totalWeight);
}

/**
 * Chance of receiving a reward in one cycle, in basis points, for equal
 * balances and unique recipients (p24: 3 of 1,000 is 0.3%).
 *
 * Equal balances is the simplest honest model to show. Which selection method
 * the programme actually uses - one dollar one weight, one verified person one
 * entry, or a hybrid - is not settled, and the paper requires independent
 * legal and fairness review before it is. The screen says that.
 */
export function chanceBps(recipients: number, savers: number): number {
  if (recipients <= 0 || savers <= 0) return 0;
  if (recipients >= savers) return 10_000;
  return Math.round((recipients / savers) * 10_000);
}

/**
 * A full modelled cycle, for the screen.
 *
 * Everything here is modelled from an assumed constant APY and a constant TVL.
 * Real cycles have expenses, losses and liabilities first, and can be negative.
 */
export interface Cycle {
  program: Program;
  tvlCents: number;
  apyBps: number;
  grossCents: number;
  split: Waterfall;
  tier: RewardTier;
  awards: number[];
  carryForwardCents: number;
}

export function modelCycle(program: Program, tvlCents: number, apyBps: number): Cycle {
  const grossCents = periodYieldCents(tvlCents, apyBps, program.days);
  const split = waterfall(grossCents);
  const tier = rewardTier(split.rewardsCents);
  const { awards, carryForwardCents } = rewardsCents(split.rewardsCents);
  return { program, tvlCents, apyBps, grossCents, split, tier, awards, carryForwardCents };
}
