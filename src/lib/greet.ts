// Home header: who to greet and the two letters in the avatar.
// `me` is /api/me's answer; displayName may not be there yet, so it's read defensively.

type Me = { displayName?: unknown; handle?: unknown } | null | undefined;

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Display name, else @handle, else the short wallet ("7GkF…pQ2x"). */
export function greetName(me: Me, address: string): string {
  const name = text(me?.displayName);
  if (name) return name;
  const handle = text(me?.handle);
  if (handle) return `@${handle}`;
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

/** Two letters from the display name or handle, else from the wallet. */
export function initialsOf(me: Me, address: string): string {
  const source = text(me?.displayName) || text(me?.handle);
  const words = source.split(/[\s_.-]+/).filter(Boolean);
  if (words.length === 0) return address.slice(0, 2).toUpperCase();
  const letters = words.length > 1 ? [...words[0]!][0]! + [...words[1]!][0]! : [...words[0]!].slice(0, 2).join("");
  return letters.toUpperCase();
}
