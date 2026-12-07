// "Diterima RM12.50": the café screen reads each new payment aloud, like the
// QR sound boxes Malaysian stalls already use. Pure parts only: the words to
// say, which orders are new, and which voice to use. The browser side is in
// src/lib/client/announcer.ts.

export type AnnounceLang = "ms" | "en";

const MS_ONES = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "lapan", "sembilan"];

function msBelow1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h === 1) parts.push("seratus");
  else if (h > 1) parts.push(`${MS_ONES[h]} ratus`);
  if (r === 10) parts.push("sepuluh");
  else if (r === 11) parts.push("sebelas");
  else if (r > 11 && r < 20) parts.push(`${MS_ONES[r - 10]} belas`);
  else if (r >= 20) parts.push(`${MS_ONES[Math.floor(r / 10)]} puluh${r % 10 ? ` ${MS_ONES[r % 10]}` : ""}`);
  else if (r > 0) parts.push(MS_ONES[r] ?? "");
  return parts.join(" ");
}

/** A whole number in Malay words: 12 → "dua belas", 1500 → "seribu lima ratus". */
export function malayNumber(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`not a count: ${n}`);
  if (n === 0) return "kosong";
  const parts: string[] = [];
  const groups: [number, string, string][] = [
    [1_000_000_000, "satu bilion", "bilion"],
    [1_000_000, "satu juta", "juta"],
    [1_000, "seribu", "ribu"],
  ];
  let rest = n;
  for (const [size, one, word] of groups) {
    const g = Math.floor(rest / size);
    rest %= size;
    if (g === 1) parts.push(one);
    else if (g > 1) parts.push(`${malayNumber(g)} ${word}`);
  }
  if (rest > 0) parts.push(msBelow1000(rest));
  return parts.join(" ");
}

const EN_ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function enBelow1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const tail = r < 20 ? (EN_ONES[r] ?? "") : `${EN_TENS[Math.floor(r / 10)]}${r % 10 ? `-${EN_ONES[r % 10]}` : ""}`;
  if (!h) return tail;
  return `${EN_ONES[h]} hundred${r ? ` and ${tail}` : ""}`;
}

/** A whole number in English words, Malaysian style: 112 → "one hundred and twelve". */
export function englishNumber(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`not a count: ${n}`);
  if (n === 0) return "zero";
  const parts: string[] = [];
  let rest = n;
  for (const [size, word] of [
    [1_000_000_000, "billion"],
    [1_000_000, "million"],
    [1_000, "thousand"],
  ] as const) {
    const g = Math.floor(rest / size);
    rest %= size;
    if (g) parts.push(`${englishNumber(g)} ${word}`);
  }
  if (rest) parts.push(parts.length && rest < 100 ? `and ${enBelow1000(rest)}` : enBelow1000(rest));
  return parts.join(" ");
}

/**
 * An amount in sen as words a speech engine reads the same everywhere:
 * 1250 → "dua belas ringgit lima puluh sen" / "twelve ringgit fifty sen".
 * Words, not "RM12.50", because engines read "RM" as letters.
 */
export function spokenRinggit(sen: number, lang: AnnounceLang): string {
  if (!Number.isSafeInteger(sen) || sen < 0) throw new RangeError(`not an amount in sen: ${sen}`);
  const num = lang === "ms" ? malayNumber : englishNumber;
  const rm = Math.floor(sen / 100);
  const s = sen % 100;
  const parts: string[] = [];
  if (rm > 0 || s === 0) parts.push(`${num(rm)} ringgit`);
  if (s > 0) parts.push(`${num(s)} sen`);
  return parts.join(" ");
}

/** What the screen shows: "Diterima" or "Received". */
export const RECEIVED: Record<AnnounceLang, string> = { ms: "Diterima", en: "Received" };

/** Above this many at once, one summary instead of a line each. */
export const MAX_SPOKEN_EACH = 3;

/** The lines to say for payments that arrived together, oldest first. */
export function announcementLines(amountsSen: readonly number[], lang: AnnounceLang): string[] {
  if (amountsSen.length === 0) return [];
  if (amountsSen.length <= MAX_SPOKEN_EACH) return amountsSen.map((sen) => `${RECEIVED[lang]}, ${spokenRinggit(sen, lang)}.`);
  const total = amountsSen.reduce((a, b) => a + b, 0);
  return lang === "ms"
    ? [`Diterima ${malayNumber(amountsSen.length)} bayaran, jumlah ${spokenRinggit(total, "ms")}.`]
    : [`Received ${englishNumber(amountsSen.length)} payments, ${spokenRinggit(total, "en")} in all.`];
}

/** Said when sound is turned on; it also unlocks speech on iPhone. */
export const SOUND_ON: Record<AnnounceLang, string> = { ms: "Bunyi dihidupkan.", en: "Sound on." };

/** Only payments this recent are read aloud: after a long gap, stay quiet. */
export const ANNOUNCE_MAX_AGE_MS = 10 * 60_000;

/**
 * Orders in `orders` that `seen` doesn't have yet and were paid recently,
 * oldest first. Adds every unseen id to `seen`, recent or not, so nothing
 * is ever read out twice.
 */
export function takeNewPaid<T extends { id: string; paidAt: string | null }>(seen: Set<string>, orders: readonly T[], now = Date.now()): T[] {
  const fresh: T[] = [];
  for (const o of orders) {
    if (seen.has(o.id)) continue;
    seen.add(o.id);
    if (!o.paidAt) continue;
    const at = Date.parse(o.paidAt);
    if (Number.isFinite(at) && now - at <= ANNOUNCE_MAX_AGE_MS) fresh.push(o);
  }
  return fresh.sort((a, b) => Date.parse(a.paidAt!) - Date.parse(b.paidAt!));
}

export interface VoiceLike {
  lang: string;
  name: string;
  localService?: boolean;
}

const EN_ORDER = ["en-MY", "en-SG", "en-GB", "en-AU", "en-IN", "en-US"];

/**
 * The voice for a language. Malay falls back to Indonesian, which reads
 * Malay words well. `lang` in the result is what the text should be in:
 * "en" when no Malay-capable voice exists, so the words still sound right.
 */
export function pickVoice<V extends VoiceLike>(voices: readonly V[], want: AnnounceLang): { voice: V | null; lang: AnnounceLang } {
  // Some phones list no voices yet still speak a language tag: let the engine choose.
  if (voices.length === 0) return { voice: null, lang: want };
  const norm = (l: string) => l.replace("_", "-").toLowerCase();
  const first = (pred: (l: string) => boolean) => {
    const matching = voices.filter((v) => pred(norm(v.lang)));
    return matching.find((v) => v.localService) ?? matching[0] ?? null;
  };
  if (want === "ms") {
    const ms = first((l) => l === "ms" || l.startsWith("ms-")) ?? first((l) => l === "id" || l.startsWith("id-"));
    if (ms) return { voice: ms, lang: "ms" };
  }
  for (const tag of EN_ORDER) {
    const v = first((l) => l === tag.toLowerCase());
    if (v) return { voice: v, lang: "en" };
  }
  return { voice: first((l) => l.startsWith("en")), lang: "en" };
}
