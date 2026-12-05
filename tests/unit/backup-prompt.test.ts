import { describe, expect, it } from "vitest";
import {
  BACKUP_PROMPT_THRESHOLD_SEN,
  backupSnoozeKey,
  parseSnooze,
  shouldShowBackupPrompt,
  snoozeUntilTomorrow,
} from "@/lib/backup-prompt";

const now = new Date(2026, 11, 5, 15, 30);
const base = { balanceSen: 50_001n, signInMethods: 1, snoozedUntil: null, now };

describe("backup prompt rule (spec 5.7a, spec 9)", () => {
  it("shows over RM 500 with one sign-in method", () => {
    expect(BACKUP_PROMPT_THRESHOLD_SEN).toBe(50_000n);
    expect(shouldShowBackupPrompt(base)).toBe(true);
    expect(shouldShowBackupPrompt({ ...base, signInMethods: ["google_oauth"] })).toBe(true);
  });

  it("not at or under RM 500, or while the balance is unknown", () => {
    expect(shouldShowBackupPrompt({ ...base, balanceSen: 50_000n })).toBe(false);
    expect(shouldShowBackupPrompt({ ...base, balanceSen: 0n })).toBe(false);
    expect(shouldShowBackupPrompt({ ...base, balanceSen: null })).toBe(false);
  });

  it("not with two or more sign-in methods, or none", () => {
    expect(shouldShowBackupPrompt({ ...base, signInMethods: 2 })).toBe(false);
    expect(shouldShowBackupPrompt({ ...base, signInMethods: ["google_oauth", "passkey"] })).toBe(false);
    expect(shouldShowBackupPrompt({ ...base, signInMethods: 0 })).toBe(false);
    expect(shouldShowBackupPrompt({ ...base, signInMethods: [] })).toBe(false);
    // The same method listed twice is still one way in.
    expect(shouldShowBackupPrompt({ ...base, signInMethods: ["passkey", "passkey"] })).toBe(true);
  });

  it("'Remind me tomorrow' hides it until the next day, then it's back", () => {
    const until = snoozeUntilTomorrow(now);
    expect(until).toEqual(new Date(2026, 11, 6, 0, 0, 0, 0));
    expect(shouldShowBackupPrompt({ ...base, snoozedUntil: until })).toBe(false);
    expect(shouldShowBackupPrompt({ ...base, snoozedUntil: until.getTime(), now: new Date(2026, 11, 5, 23, 59) })).toBe(false);
    expect(shouldShowBackupPrompt({ ...base, snoozedUntil: until, now: until })).toBe(true);
    expect(shouldShowBackupPrompt({ ...base, snoozedUntil: until, now: new Date(2026, 11, 7, 9) })).toBe(true);
  });

  it("tomorrow rolls over months and years", () => {
    expect(snoozeUntilTomorrow(new Date(2026, 11, 31, 22))).toEqual(new Date(2027, 0, 1));
  });

  it("stored snooze is parsed strictly", () => {
    expect(backupSnoozeKey("abc")).toBe("splash-backup-snooze:abc");
    expect(parseSnooze("1765000000000")).toBe(1765000000000);
    expect(parseSnooze(null)).toBeNull();
    expect(parseSnooze("tomorrow")).toBeNull();
    expect(parseSnooze("-1")).toBeNull();
  });
});
