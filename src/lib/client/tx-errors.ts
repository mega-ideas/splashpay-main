/**
 * Reading what a wallet says when a transaction never made it onto Solana.
 *
 * The transaction the server hands the wallet carries a blockhash, and a
 * blockhash is only good for about a minute. Everything between building it
 * and the person tapping approve - reading the sheet, a passkey prompt, a
 * slow phone, a judge taking their time - spends that minute. Past it the
 * network refuses the transaction outright.
 *
 * Privy reports that as "Something went wrong", which tells a café customer
 * nothing and reads like their money might be in limbo. It isn't: this is
 * the one failure where the network never accepted the transaction at all,
 * so nothing moved and trying again is safe. That is worth saying out loud,
 * and it is why this is detected separately from every other failure.
 */

/** Every string anywhere in a thrown value, however the wallet nested it. */
function strings(value: unknown, depth = 0): string[] {
  if (depth > 4 || value == null) return [];
  if (typeof value === "string") return [value];
  if (typeof value !== "object") return [];
  const out: string[] = [];
  if (value instanceof Error) {
    out.push(value.message, value.name);
    // `cause` is an own property but not an enumerable one, so the loop
    // below would walk straight past the wrapped error that holds the only
    // useful words.
    if (value.cause != null) out.push(...strings(value.cause, depth + 1));
  }
  for (const v of Object.values(value as Record<string, unknown>)) out.push(...strings(v, depth + 1));
  return out.filter(Boolean);
}

/**
 * Did this fail because the transaction's blockhash had expired?
 *
 * Matches what the RPC, the web3 libraries and the wallets each call it. A
 * false negative only costs the generic message; a false positive would
 * promise nothing moved when something might have, so the patterns are the
 * specific ones and nothing looser.
 */
export function isExpiredBlockhash(err: unknown): boolean {
  // Our own translated error says none of the words below, on purpose.
  if (err instanceof PaymentWindowClosedError) return true;
  const text = strings(err).join(" | ");
  return (
    /blockhash\s*not\s*found/i.test(text) ||
    /BlockhashNotFound/.test(text) ||
    /block\s*height\s*exceeded/i.test(text) ||
    /TransactionExpired/i.test(text)
  );
}

/**
 * What to tell someone whose payment window ran out.
 *
 * Says the three things they need: it didn't go through, their money is
 * untouched, and what to do. No error code, no "blockhash" - the word means
 * nothing to someone buying a coffee.
 */
export const EXPIRED_BLOCKHASH_MESSAGE = "That took too long and the payment window closed. No money moved. Tap to try again.";

/**
 * The expired window, once we've recognised it.
 *
 * Thrown in place of the wallet's own error so every flow that already shows
 * `e.message` says something true and useful without each one having to know
 * about blockhashes. Carries the original as `cause`.
 */
export class PaymentWindowClosedError extends Error {
  override readonly name = "PaymentWindowClosedError";
  constructor(cause?: unknown) {
    super(EXPIRED_BLOCKHASH_MESSAGE, { cause });
  }
}

/**
 * How long a built transaction is offered for signing, in milliseconds.
 *
 * Comfortably inside the network's own window, because the failure past it
 * is not a retry but a dead end: the wallet shows "Something went wrong"
 * over a retry button that re-sends the same dead transaction.
 */
export const SIGNING_WINDOW_MS = 45_000;

/** How long to wait for the wallet before offering a way off the sheet. */
export const WALLET_PATIENCE_MS = 25_000;

/**
 * Has the transaction on offer been sitting here too long to sign?
 *
 * Only while idle: once the wallet has the transaction the outcome is the
 * wallet's to report, and a sheet that changed its mind underneath a pending
 * signature would be lying about what it just sent. `canRestart` keeps the
 * question from being asked where there is nothing to offer instead - saying
 * "too late" with no way forward is worse than letting the attempt fail.
 */
export function signingWindowClosed(a: { builtAt?: number | null; now: number; busy?: boolean; canRestart?: boolean }): boolean {
  if (!a.canRestart || !a.builtAt || a.busy) return false;
  return a.now - a.builtAt > SIGNING_WINDOW_MS;
}

/**
 * Has the wallet stopped answering?
 *
 * A `waitingSince` of 0 means the clock has not been read yet, which counts
 * as no time passed: better to keep Cancel disabled a moment longer than to
 * offer an escape from a payment that is really still in flight.
 */
export function walletStopped(a: { busy?: boolean; waitingSince?: number | null; now: number }): boolean {
  if (!a.busy || !a.waitingSince) return false;
  return a.now - a.waitingSince > WALLET_PATIENCE_MS;
}

/**
 * What to tell someone whose build went stale before they approved it.
 *
 * Used where there is no re-quote to offer in place, so it has to say what to
 * do next. The café sheet has a "Start again" button instead and says its own
 * thing; these flows send the person back to the amount they typed, which is
 * still on the screen behind the sheet.
 */
export const STALE_BUILD_MESSAGE = "This has been open a while, so its price and network window are out of date. Close this and set it up again - nothing has moved.";

/**
 * Is this build too old to hand to a wallet?
 *
 * Called just before signing. Signing past the window fails, and the failure
 * is not a retry: the wallet shows "Something went wrong" over a button that
 * re-sends the same dead transaction. Refusing early keeps the sheet alive
 * and the person in control.
 */
export function buildTooOldToSign(builtAt: number | null | undefined, now: number): boolean {
  if (!builtAt) return false;
  return now - builtAt > SIGNING_WINDOW_MS;
}

/**
 * This device's clock, for stamping when a build arrived.
 *
 * The server's clock is not used on purpose: every comparison here is between
 * two readings of the same clock, so skew between the two machines cannot
 * make a fresh build look stale or the other way round. Wrapping the call
 * also keeps React's purity rule satisfied, which cannot tell that these
 * readings happen in event handlers rather than during a render.
 */
export function arrivedAt(): number {
  return Date.now();
}
