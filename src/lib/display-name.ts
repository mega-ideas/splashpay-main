// Display name on Me ("Sky"): the name people see, separate from the @handle.
// Pure, so the server (PATCH /api/me), the Me screen and the unit tests share
// one rule: trimmed, 1 to 40 characters, no control characters, no "@" (so a
// name can't pass for someone's @handle).

export const DISPLAY_NAME_MAX = 40;

export type DisplayNameCheck = { ok: true; name: string } | { ok: false; reason: string };

// C0/C1 controls, plus the line and paragraph separators and bidi overrides
// that can make text render as something else.
const CONTROL_RE = /[\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069]/u;

export function checkDisplayName(input: unknown): DisplayNameCheck {
  if (typeof input !== "string") return { ok: false, reason: "Enter a name." };
  const name = input.normalize("NFC").trim();
  if (name.length === 0) return { ok: false, reason: "Enter a name." };
  // Count characters as people see them (code points), not UTF-16 units.
  if ([...name].length > DISPLAY_NAME_MAX) return { ok: false, reason: `${DISPLAY_NAME_MAX} characters at most.` };
  if (CONTROL_RE.test(name)) return { ok: false, reason: "Use letters, numbers, spaces and punctuation only." };
  if (name.includes("@") || name.includes("\uFF20")) return { ok: false, reason: "Leave out the @. Your @handle shows under your name." };
  return { ok: true, name };
}
