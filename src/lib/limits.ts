// Spending limits (spec 5.7b and 7). Pure, so the server and tests agree.
//
// - Unverified users: RM 1,500 a day across Splash flows. Verification is
//   design-only for the hackathon, so everyone is unverified.
// - Mainnet during judging: a lower per-user cap (spec 7), RM 200 a day.
// The day runs midnight to midnight Malaysia time (UTC+8).

export const UNVERIFIED_DAILY_CAP_SEN = 150_000n;
export const JUDGING_DAILY_CAP_SEN = 20_000n;

const MYT_OFFSET_MS = 8 * 3600_000;

/** Start of today in Malaysia time, as a UTC Date. */
export function startOfMytDay(now = new Date()): Date {
  const shifted = now.getTime() + MYT_OFFSET_MS;
  const midnight = shifted - (((shifted % 86_400_000) + 86_400_000) % 86_400_000);
  return new Date(midnight - MYT_OFFSET_MS);
}

/** Midnight tonight in Malaysia time, as a UTC Date (when today's limit resets). */
export function endOfMytDay(now = new Date()): Date {
  return new Date(startOfMytDay(now).getTime() + 86_400_000);
}

export function dailyCapSen(cluster: "devnet" | "mainnet-beta"): bigint {
  return cluster === "mainnet-beta" ? JUDGING_DAILY_CAP_SEN : UNVERIFIED_DAILY_CAP_SEN;
}

export type CapCheck = { ok: true; leftSen: bigint } | { ok: false; leftSen: bigint; reason: string };

export function checkDailyCap(spentTodaySen: bigint, amountSen: bigint, capSen: bigint): CapCheck {
  const left = capSen > spentTodaySen ? capSen - spentTodaySen : 0n;
  if (amountSen <= left) return { ok: true, leftSen: left };
  return {
    ok: false,
    leftSen: left,
    reason: left === 0n ? "You've reached today's limit. Verify once (coming soon) to raise it." : "That's over today's limit. Verify once (coming soon) to raise it.",
  };
}
