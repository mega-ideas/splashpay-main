// A saved recipient's nickname ("Mak", "Abang Faiz"): the user's own label,
// private to them. Trimmed, at most 40 characters, and no control or
// direction-override characters (those can make one name look like another).

export const NICKNAME_MAX = 40;

// C0/C1 controls, zero-width and bidi embedding/override/isolate characters.
const FORBIDDEN = /[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁠-⁤⁦-⁩﻿]/;

export type NicknameCheck = { ok: true; nickname: string | null } | { ok: false; reason: string };

/** Clean a nickname; empty means "no nickname" (null). */
export function checkNickname(input: string | null | undefined): NicknameCheck {
  if (input === null || input === undefined) return { ok: true, nickname: null };
  if (FORBIDDEN.test(input)) return { ok: false, reason: "Use letters, numbers and spaces only." };
  const s = input.trim().replace(/\s+/g, " ");
  if (!s) return { ok: true, nickname: null };
  if ([...s].length > NICKNAME_MAX) return { ok: false, reason: `Keep it to ${NICKNAME_MAX} characters.` };
  return { ok: true, nickname: s };
}
