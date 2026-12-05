// Backup sign-in prompt (spec 5.7a, D24). Your sign-in is your recovery, so
// once you hold real money with only one way in, Splash asks you to add a
// second. "Remind me tomorrow" hides it until the next day; it comes back
// until a second sign-in is added. Money is integer sen.

/** RM 500. The prompt shows when the balance is over this. */
export const BACKUP_PROMPT_THRESHOLD_SEN = 50_000n;

export interface BackupPromptInput {
  /** Wallet balance in sen, or null while it's unknown. */
  balanceSen: bigint | null;
  /** The sign-in methods linked (or just how many). */
  signInMethods: number | readonly string[];
  /** Snoozed until this time (ms since epoch or Date); null if never snoozed. */
  snoozedUntil: number | Date | null;
  now: number | Date;
}

const ms = (t: number | Date) => (typeof t === "number" ? t : t.getTime());

export function shouldShowBackupPrompt(i: BackupPromptInput): boolean {
  if (i.balanceSen === null || i.balanceSen <= BACKUP_PROMPT_THRESHOLD_SEN) return false;
  const count = typeof i.signInMethods === "number" ? i.signInMethods : new Set(i.signInMethods).size;
  // Zero means not signed in (or a test wallet): nothing to back up yet.
  if (count !== 1) return false;
  if (i.snoozedUntil !== null && ms(i.now) < ms(i.snoozedUntil)) return false;
  return true;
}

/** "Remind me tomorrow": the start of the next day, in the phone's own time zone. */
export function snoozeUntilTomorrow(now: number | Date): Date {
  const d = new Date(ms(now));
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);
}

/** localStorage key for the snooze, per wallet. */
export const backupSnoozeKey = (wallet: string) => `splash-backup-snooze:${wallet}`;

/** Read a stored snooze value (ms since epoch as a string); anything odd counts as no snooze. */
export function parseSnooze(raw: string | null): number | null {
  if (!raw || !/^\d{1,15}$/.test(raw)) return null;
  return Number(raw);
}
