// @handles (spec 5.4). Lowercase letters, digits and underscore, 3 to 20
// characters. Names that could pass for Splash staff or the system are held
// back so nobody can pose as support.

export const HANDLE_RE = /^[a-z0-9_]{3,20}$/;

const RESERVED = new Set([
  "admin",
  "administrator",
  "help",
  "helpdesk",
  "moderator",
  "movelabs",
  "official",
  "root",
  "security",
  "splash",
  "splashpay",
  "staff",
  "support",
  "system",
  "team",
  "verify",
  "wallet",
]);

/** "@Aisyah " -> "aisyah". Doesn't validate. */
export function normalizeHandle(input: string): string {
  return input.trim().replace(/^@+/, "").toLowerCase();
}

export type HandleCheck = { ok: true; handle: string } | { ok: false; reason: string };

export function checkHandle(input: string): HandleCheck {
  const h = normalizeHandle(input);
  if (h.length < 3) return { ok: false, reason: "At least 3 characters." };
  if (h.length > 20) return { ok: false, reason: "20 characters at most." };
  if (!HANDLE_RE.test(h)) return { ok: false, reason: "Use letters, numbers and _ only." };
  if (RESERVED.has(h) || h.startsWith("splash_") || h.endsWith("_support")) return { ok: false, reason: "That handle is reserved." };
  return { ok: true, handle: h };
}
