// What a deposit means for the user, and whether Splash will use it (D19).
//
// Every deposit is checked before Splash uses it in its own flows. The money
// is already in the user's own wallet either way: the check only decides
// what Splash will do with it. A deposit is usable when the check came back
// clear AND we know where it came from (a linked wallet, another Splash
// user, or an exchange the user named). Never approved on a provider error.

export type ScreeningStatus = "checking" | "clear" | "flagged" | "error";

export const SOURCE_KINDS = ["linked", "splash_user", "exchange:hata", "exchange:blox", "exchange:other"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

/** What the user can say about a deposit from an address Splash doesn't know. */
export const DECLARABLE = ["exchange:hata", "exchange:blox", "exchange:other"] as const;
export type Declarable = (typeof DECLARABLE)[number];

export const CHECK_WINDOW_MS = 5 * 60_000;

export type DepositState = "checking" | "still-checking" | "ready" | "rejected";

export function isSourceKind(v: unknown): v is SourceKind {
  return typeof v === "string" && (SOURCE_KINDS as readonly string[]).includes(v);
}

export function depositState(d: { screening: ScreeningStatus; sourceKind: string | null; createdAt: Date }, now = Date.now()): {
  state: DepositState;
  needsSource: boolean;
} {
  const known = isSourceKind(d.sourceKind);
  if (d.screening === "flagged") return { state: "rejected", needsSource: false };
  if (d.screening === "clear" && known) return { state: "ready", needsSource: false };
  const late = now - d.createdAt.getTime() > CHECK_WINDOW_MS;
  return { state: late ? "still-checking" : "checking", needsSource: !known };
}

export function isUsable(d: { screening: ScreeningStatus; sourceKind: string | null; createdAt: Date }): boolean {
  return depositState(d).state === "ready";
}

/**
 * When to ask the screening provider again: every 20 s for the first five
 * minutes, then every 5 minutes. A clear or flagged result is final.
 */
export function shouldScreen(d: { screening: ScreeningStatus; screenedAt: Date | null; createdAt: Date }, now = Date.now()): boolean {
  if (d.screening === "clear" || d.screening === "flagged") return false;
  if (!d.screenedAt) return true;
  const early = now - d.createdAt.getTime() < CHECK_WINDOW_MS;
  return now - d.screenedAt.getTime() >= (early ? 20_000 : CHECK_WINDOW_MS);
}

export type SpendCheck = { ok: true } | { ok: false; reason: string };

/**
 * Splash won't spend money from deposits that aren't usable yet. `held` is
 * the total of such deposits in this token; `rejected` is the part that was
 * flagged. The wallet may already have moved some of it out on its own, so
 * only what's left above the held amount counts as spendable.
 */
export function checkSpendable(balance: bigint, held: { total: bigint; rejected: bigint }, amount: bigint): SpendCheck {
  const spendable = balance > held.total ? balance - held.total : 0n;
  if (amount <= spendable) return { ok: true };
  if (amount > balance) return { ok: false, reason: "Not enough money in your wallet." };
  if (held.rejected > 0n && held.rejected >= held.total) {
    return { ok: false, reason: "Splashz can't use money from a deposit it couldn't accept. It's still in your wallet." };
  }
  return {
    ok: false,
    reason: "Part of your balance arrived recently and is still being checked (about 5 minutes). It's already in your wallet; Splashz can use it once the check is done.",
  };
}
