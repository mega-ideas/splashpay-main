import type { CoinProfile, CoinStats, Vs } from "@/lib/market";

// A coin's profile for Market detail, from CoinGecko's `/coins/{id}`: key
// stats in the unit shown, the description as plain text, a few categories
// and safe links. Pure functions, so they can be tested without CoinGecko.
//
// CoinGecko's description is HTML with <a> tags. It is never rendered as
// HTML: tags are stripped here and the result is shown as React text, which
// escapes anything left over.

/** The parts of CoinGecko's `/coins/{id}` answer that Market reads. */
export interface CgCoinFull {
  id?: string;
  description?: Record<string, string | null | undefined> | null;
  categories?: unknown;
  genesis_date?: unknown;
  hashing_algorithm?: unknown;
  links?: {
    homepage?: unknown;
    whitepaper?: unknown;
    blockchain_site?: unknown;
  } | null;
  market_data?: {
    high_24h?: Record<string, number | null> | null;
    low_24h?: Record<string, number | null> | null;
    ath?: Record<string, number | null> | null;
    ath_date?: Record<string, string | null> | null;
    ath_change_percentage?: Record<string, number | null> | null;
    atl?: Record<string, number | null> | null;
    atl_date?: Record<string, string | null> | null;
    atl_change_percentage?: Record<string, number | null> | null;
    circulating_supply?: number | null;
    total_supply?: number | null;
    max_supply?: number | null;
    max_supply_infinite?: boolean | null;
  } | null;
}

/** Most of a description a phone screen needs; the rest is on CoinGecko. */
export const DESCRIPTION_MAX = 6000;
export const CATEGORIES_MAX = 4;

const NAMED: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
};

/** Decode HTML entities once (so "&amp;lt;" stays "&lt;" as text). */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      // No control characters, surrogates or out-of-range code points.
      if (!Number.isFinite(code) || code < 32 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) || (code >= 0x7f && code < 0xa0)) return "";
      return String.fromCodePoint(code);
    }
    return NAMED[body.toLowerCase()] ?? m;
  });
}

/**
 * HTML to plain text: scripts, styles and comments removed with their
 * contents, every tag stripped (link text kept, the link dropped), entities
 * decoded once, whitespace tidied, paragraphs kept. Null when nothing's left.
 */
export function htmlToText(html: unknown, max = DESCRIPTION_MAX): string | null {
  if (typeof html !== "string" || html.trim() === "") return null;
  let s = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|iframe|object|template)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])\s*>/gi, "\n\n")
    .replace(/<[^>]*>/g, "")
    // A stray "<" with no closing ">" ends the text rather than leaking a tag.
    .replace(/<[a-z!/][\s\S]*$/i, "");
  s = decodeEntities(s)
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (s === "") return null;
  if (s.length > max) s = `${s.slice(0, max).replace(/\s+\S*$/, "")}…`;
  return s;
}

/** An absolute http(s) URL with no username or password, or null. */
export function safeHttpUrl(u: unknown): string | null {
  if (typeof u !== "string") return null;
  const s = u.trim();
  if (s === "" || s.length > 2000 || /[\s"'<>`]/.test(s)) return null;
  try {
    const url = new URL(s);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password || !url.hostname.includes(".")) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** The first safe URL in a CoinGecko link list (or a single link). */
export function firstSafeUrl(list: unknown): string | null {
  const items = Array.isArray(list) ? list : [list];
  for (const item of items) {
    const ok = safeHttpUrl(item);
    if (ok) return ok;
  }
  return null;
}

const fin = (n: unknown): number | null => (typeof n === "number" && Number.isFinite(n) ? n : null);
const nonNeg = (n: unknown): number | null => {
  const v = fin(n);
  return v !== null && v >= 0 ? v : null;
};
const isoDate = (s: unknown): string | null => (typeof s === "string" && !Number.isNaN(Date.parse(s)) ? new Date(s).toISOString() : null);

function shortText(s: unknown, max: number): string | null {
  if (typeof s !== "string") return null;
  const t = decodeEntities(s.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
  return t === "" ? null : t.slice(0, max);
}

/** Key stats in one unit, straight from CoinGecko's market data for that currency. */
export function statsFrom(md: CgCoinFull["market_data"], vs: Vs): CoinStats {
  const m = md ?? {};
  const max = nonNeg(m.max_supply);
  return {
    high24h: nonNeg(m.high_24h?.[vs]),
    low24h: nonNeg(m.low_24h?.[vs]),
    circulating: nonNeg(m.circulating_supply),
    total: nonNeg(m.total_supply),
    max,
    // Only claim "no cap" when CoinGecko says so and gives no cap.
    maxInfinite: m.max_supply_infinite === true && (max === null || max === 0),
    ath: nonNeg(m.ath?.[vs]),
    athDate: isoDate(m.ath_date?.[vs]),
    athChangePct: fin(m.ath_change_percentage?.[vs]),
    atl: nonNeg(m.atl?.[vs]),
    atlDate: isoDate(m.atl_date?.[vs]),
    atlChangePct: fin(m.atl_change_percentage?.[vs]),
  };
}

/** The profile Market shows, from CoinGecko's `/coins/{id}` answer. */
export function profileFrom(raw: CgCoinFull | null | undefined, vs: Vs): CoinProfile {
  const c = raw ?? {};
  const categories = Array.isArray(c.categories)
    ? [...new Set(c.categories.map((x) => shortText(x, 40)).filter((x): x is string => x !== null))].slice(0, CATEGORIES_MAX)
    : [];
  const genesis = typeof c.genesis_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(c.genesis_date) ? c.genesis_date : null;
  return {
    description: htmlToText(c.description?.en),
    categories,
    genesisDate: genesis,
    hashingAlgorithm: shortText(c.hashing_algorithm, 40),
    links: {
      homepage: firstSafeUrl(c.links?.homepage),
      whitepaper: firstSafeUrl(c.links?.whitepaper),
      explorer: firstSafeUrl(c.links?.blockchain_site),
    },
    stats: statsFrom(c.market_data, vs),
  };
}

/** "Bitcoin's website" style label for a link: its host without "www.". */
export function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
