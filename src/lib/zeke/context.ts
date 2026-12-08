// Where the Zeke button was tapped, so /zeke can go back there and lead with
// a suggestion that fits the screen. Suggestions are text the user can tap
// into the box: Zeke still only drafts, and nothing runs without approval.

export const ZEKE_CONTEXTS = ["home", "grow", "card", "market"] as const;
export type ZekeContext = (typeof ZEKE_CONTEXTS)[number];

/**
 * The first suggestion chip on /zeke for each tab. Each one is something Zeke
 * actually handles: a send it can draft, or the read-only "spending this
 * week" answer (isSpendingQuestion). Never a question about owing or credit
 * (the Card is a concept, D51), and nothing Zeke would answer with "how much?".
 */
export const ZEKE_FIRST_SUGGESTION: Record<ZekeContext, string> = {
  market: "What did I spend this week?",
  grow: "How much did I spend this week?",
  card: "Spending this week",
  home: "Pay Aisyah RM50",
};

/** The tab a path belongs to; anything else counts as Home. */
export function zekeContextFor(pathname: string): ZekeContext {
  const first = pathname.split(/[?#]/)[0]!.split("/")[1] ?? "";
  return (ZEKE_CONTEXTS as readonly string[]).includes(first) ? (first as ZekeContext) : "home";
}

export function parseZekeContext(v: string | string[] | undefined | null): ZekeContext | null {
  const s = Array.isArray(v) ? v[0] : v;
  return s && (ZEKE_CONTEXTS as readonly string[]).includes(s) ? (s as ZekeContext) : null;
}

/**
 * Where Back on /zeke goes. Only a path on this site: anything that could
 * leave it (a scheme, `//host`, a backslash) falls back to Home, as does
 * /zeke itself.
 */
export function safeZekeFrom(v: string | string[] | undefined | null): string {
  const s = Array.isArray(v) ? v[0] : v;
  if (!s || !s.startsWith("/") || s.startsWith("//") || s.includes("\\") || /[\u0000-\u001f]/.test(s)) return "/";
  if (s === "/zeke" || s.startsWith("/zeke?") || s.startsWith("/zeke/")) return "/";
  return s;
}

/** The Zeke button's link from a screen. */
export function zekeHref(pathname: string): string {
  const from = safeZekeFrom(pathname);
  return `/zeke?from=${encodeURIComponent(from)}&context=${zekeContextFor(from)}`;
}
