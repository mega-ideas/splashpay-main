// Splitting one café bill between the people at the table (D53).
//
// A share is not a discount and not an estimate: the shares have to add back
// up to the bill exactly, because the café is owed the bill and nothing else.
// Money is integer sen here as everywhere, so the only question a split asks
// is what to do with the sen that will not divide - and the answer is never
// to round, because rounding each share either shorts the café or overcharges
// the table.

/**
 * The most ways one bill can be split. Six is a table, not a policy: past
 * that the share QRs stop fitting on one phone screen and the thing to build
 * is a different screen, not a bigger number.
 */
export const MAX_SPLIT_WAYS = 6;
export const MIN_SPLIT_WAYS = 2;

/** The ways a table is offered, as buttons: 2 through 6. */
export const SPLIT_CHOICES: readonly number[] = Array.from({ length: MAX_SPLIT_WAYS - MIN_SPLIT_WAYS + 1 }, (_, i) => MIN_SPLIT_WAYS + i);

export class SplitError extends Error {}

/**
 * Divide a bill into `ways` shares, in sen, that sum to exactly `totalSen`.
 *
 * The sen that will not divide are handed out one each to the earliest
 * shares, so RM 104.75 three ways is 34.92 + 34.92 + 34.91 and not three
 * shares of 34.9166… rounded to taste. The first person to pay covers the
 * extra sen, which is the convention a table already expects from splitting a
 * paper bill, and it is visible: every share shows its own amount before
 * anyone pays.
 */
export function splitSen(totalSen: number, ways: number): number[] {
  if (!Number.isSafeInteger(totalSen) || totalSen <= 0) throw new SplitError("Bad bill total.");
  if (!Number.isInteger(ways) || ways < MIN_SPLIT_WAYS || ways > MAX_SPLIT_WAYS) {
    throw new SplitError(`A bill can be split between ${MIN_SPLIT_WAYS} and ${MAX_SPLIT_WAYS} people.`);
  }
  // Nobody can be asked for nothing: a share of zero sen is an order that can
  // never be paid, so a bill too small to go round is refused outright.
  if (totalSen < ways) throw new SplitError("This bill is too small to split that many ways.");

  const base = Math.floor(totalSen / ways);
  const extra = totalSen % ways;
  return Array.from({ length: ways }, (_, i) => (i < extra ? base + 1 : base));
}

/** "Share 2 of 4", for the receipt line and the café's order card. */
export function shareLabel(index: number, ways: number): string {
  return `Share ${index + 1} of ${ways}`;
}

/**
 * How a split is going, for the café and for whoever opened it.
 *
 * Counted from the shares' own statuses rather than stored on a parent row:
 * each share is an ordinary order that the program settles on its own ledger
 * bit, so the shares are the truth and a parent total would only be a second
 * copy of it to get out of step.
 */
export function splitProgress(shares: readonly { status: string }[]): {
  paid: number;
  ways: number;
  settled: boolean;
  label: string;
} {
  const ways = shares.length;
  const paid = shares.filter((s) => s.status === "paid").length;
  return { paid, ways, settled: ways > 0 && paid === ways, label: `${paid} of ${ways} paid` };
}
