// Zeke's typed-request parser (spec 5.7). Rule-based on purpose: no model reads
// typed text, so typed text can never talk its way into a draft. It accepts a
// small grammar in English and Malay and refuses everything else:
//
//   <verb> [to] <who> <amount> [for <note>]     "Pay Aisyah RM50 for dinner"
//   <verb> <amount> to <who> [for <note>]       "hantar RM5 kepada @aisyah"
//
// Amounts come out as integer sen. Number words ("fifty ringgit", "lima puluh
// ringgit") are understood so spoken requests read the same as typed ones.

import { formatRinggit, parseRinggit } from "@/lib/money";
import { checkHandle } from "@/lib/handles";
import { dailyCapSen } from "@/lib/limits";
import type { Cluster } from "@/lib/config";
import { containsRawAddress, fold, hasHiddenCharacters, looksLikeInstruction } from "@/lib/zeke/injection";

/** Same as one Send's limit (MAX_SEND_SEN in server/send.ts): RM 1,000. */
export const ZEKE_MAX_SEND_SEN = 100_000n;
export const MAX_REQUEST_CHARS = 160;

/** The most Zeke will draft at once: one send's limit, never above today's cap. */
export function zekeCapSen(cluster: Cluster): bigint {
  const day = dailyCapSen(cluster);
  return day < ZEKE_MAX_SEND_SEN ? day : ZEKE_MAX_SEND_SEN;
}

export interface SendIntent {
  kind: "send";
  /** Normalised handle (no @). */
  to: string;
  /** Typed as @handle (may be someone new) rather than a bare name (must be saved). */
  toIsHandle: boolean;
  amountSen: bigint;
  /** Short note like "dinner", shown on the draft. Never sent on-chain. */
  note: string | null;
}

export type RefusalCode =
  | "empty"
  | "too_long"
  | "injection"
  | "address"
  | "currency"
  | "amount"
  | "over_limit"
  | "multiple"
  | "recipient"
  | "note"
  | "unknown";

export type ParseResult = { ok: true; intent: SendIntent } | { ok: false; code: RefusalCode; reason: string };

const refuse = (code: RefusalCode, reason: string): ParseResult => ({ ok: false, code, reason });

export const EXAMPLE = "Pay Aisyah RM50";
const HOW = `Try something like “${EXAMPLE}” or “Bayar @aisyah RM10”.`;

// ---------------------------------------------------------------- numbers

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  kosong: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, lapan: 8, sembilan: 9,
  sepuluh: 10, sebelas: 11,
};
const SCALES = new Set(["hundred", "thousand", "ratus", "ribu", "puluh", "belas", "seratus", "seribu"]);
const isNumberWord = (w: string) => w in UNITS || SCALES.has(w) || w === "a";

function wordsValue(words: string[]): number | null {
  let total = 0;
  let current = 0;
  let last = 0;
  let any = false;
  for (const w of words) {
    if (w === "a") {
      current += 1;
      last = 1;
      continue;
    }
    if (w in UNITS) {
      current += UNITS[w]!;
      last = UNITS[w]!;
      any = true;
    } else if (w === "puluh") {
      if (!last) return null;
      current += last * 9;
      last = 0;
    } else if (w === "belas") {
      if (!last) return null;
      current += 10;
      last = 0;
    } else if (w === "hundred" || w === "ratus") {
      const unit = last || 1;
      current = current - last + unit * 100;
      last = 0;
      any = true;
    } else if (w === "seratus") {
      current += 100;
      last = 0;
      any = true;
    } else if (w === "thousand" || w === "ribu" || w === "seribu") {
      total += (w === "seribu" ? 1 : current || 1) * 1000;
      if (w === "seribu") total += current;
      current = 0;
      last = 0;
      any = true;
    }
  }
  return any ? total + current : null;
}

/** "fifty ringgit" -> "50 ringgit", "dua puluh lima" -> "25". Joiners "and"/"dan" stay inside a run. */
export function numberWordsToDigits(text: string): string {
  const words = text.split(" ");
  const out: string[] = [];
  for (let i = 0; i < words.length; ) {
    if (!isNumberWord(words[i]!) || (words[i] === "a" && !isNumberWord(words[i + 1] ?? ""))) {
      out.push(words[i]!);
      i++;
      continue;
    }
    const run: string[] = [];
    let j = i;
    while (j < words.length) {
      const w = words[j]!;
      if (isNumberWord(w)) run.push(w);
      else if ((w === "and" || w === "dan") && run.length && isNumberWord(words[j + 1] ?? "") && words[j + 1] !== "a") {
        // "one hundred and fifty" but not "50 ringgit and 50 sen" (handled by the amount grammar).
        const prev = run[run.length - 1]!;
        if (!(prev === "hundred" || prev === "ratus" || prev === "seratus" || prev === "thousand" || prev === "ribu" || prev === "seribu")) break;
      } else break;
      j++;
    }
    const v = wordsValue(run);
    if (v === null) {
      out.push(words[i]!);
      i++;
    } else {
      out.push(String(v));
      i = j;
    }
  }
  return out.join(" ");
}

// ---------------------------------------------------------------- grammar

const VERBS = "pay|send|transfer|give|bayar|bayarkan|hantar|hantarkan|kirim|pindah|pindahkan|beri|bagi";
const TO = "to|kepada|kpd|pada|ke|kat";
const NUM = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?`;
const AMOUNT =
  String.raw`(?:rm\s?(?<a>${NUM})(?:\s?ringgit)?` +
  String.raw`|(?<b>${NUM})\s?(?:ringgit|rm)(?:\s(?:and\s|dan\s)?(?<bs>\d{1,2})\s?sen)?` +
  String.raw`|(?<c>\d{1,2})\s?sen` +
  String.raw`|(?<d>${NUM}))`;
const WHO = String.raw`(?<who>@?[a-z][a-z0-9_]{1,24})`;

const PATTERNS = [
  new RegExp(String.raw`^(?:${VERBS})\s(?:(?:${TO})\s)?${WHO}\s${AMOUNT}$`),
  new RegExp(String.raw`^(?:${VERBS})\s${AMOUNT}\s(?:${TO})\s${WHO}$`),
];

const NOT_PEOPLE = new Set([
  ...VERBS.split("|"),
  ...TO.split("|"),
  "me", "myself", "saya", "aku", "diri", "everyone", "everybody", "all", "semua", "orang", "someone", "anyone",
  "rm", "ringgit", "sen", "money", "duit", "wang", "zeke", "it", "them", "him", "her", "dia", "mereka",
]);

const LEAD = /^(?:(?:hi|hey|hello|ok|okay|ya)\s)?(?:zeke[,:]?\s)?(?:(?:please|pls|plz|can you|could you|tolong|sila|boleh)\s)*/;
const TRAIL = /(?:\s(?:please|pls|plz|thanks|thank you|terima kasih|tq|ya|now|sekarang))+$/;

function cleanNote(raw: string): string | null | "bad" {
  const n = raw.trim().replace(/^(?:the|my)\s/, "");
  if (!n) return null;
  if (!/^[a-z][a-z' -]{0,39}$/.test(n) || n.split(" ").length > 5) return "bad";
  return n;
}

/**
 * Turn a typed (or transcribed) request into a send intent, or refuse with a
 * reason the person can act on. `capSen` defaults to the devnet cap; the
 * server passes the cap for its cluster.
 */
export function parseRequest(input: string, opts: { capSen?: bigint } = {}): ParseResult {
  const capSen = opts.capSen ?? zekeCapSen("devnet");
  if (!input || !input.trim()) return refuse("empty", `Tell Zeke who to pay and how much. ${HOW}`);
  if (input.length > MAX_REQUEST_CHARS) return refuse("too_long", `Keep it to one short request. ${HOW}`);
  if (hasHiddenCharacters(input)) return refuse("injection", "That request has hidden characters, so Zeke didn't draft anything.");
  if (looksLikeInstruction(input)) return refuse("injection", "That reads like instructions to Zeke, not a payment. Zeke only drafts simple payments, and you approve each one.");
  if (containsRawAddress(input)) return refuse("address", "Zeke never pays a raw wallet address. Use Send with their @handle, or pay someone you've sent to before.");

  let t = fold(input)
    .replace(/[“”"‘’]/g, (c) => (c === "‘" || c === "’" ? "'" : ""))
    .replace(/[.!?]+$/, "")
    .trim();
  t = t.replace(LEAD, "").replace(TRAIL, "").trim();
  t = numberWordsToDigits(t);

  if (/(\$|\busd\b|\busdc\b|\busdt\b|\bsgd\b|\beur\b|\bdollars?\b|\bsol\b|\bmyrc\b|\bbtc\b|\beth\b|\bringgit\s+(?:singapore|brunei)\b)/.test(t)) {
    return refuse("currency", "Zeke drafts in ringgit only. Say the amount like RM50.");
  }
  if (/-\s?(?:rm\s?)?\d/.test(t)) return refuse("amount", "That amount isn't valid. Use a positive amount like RM50.");

  // Split off an optional note: "... for dinner" / "... untuk makan".
  let core = t;
  let note: string | null = null;
  const noteAt = t.search(/\s(?:for|untuk|utk|sebab)\s/);
  if (noteAt > 0) {
    core = t.slice(0, noteAt).trim();
    const cleaned = cleanNote(t.slice(noteAt).replace(/^\s(?:for|untuk|utk|sebab)\s/, ""));
    if (cleaned === "bad") return refuse("note", `Keep the note short, like “for dinner”. ${HOW}`);
    note = cleaned;
  }
  core = core.replace(/,\s/g, " ").replace(/\s+/g, " ").trim();

  let m: RegExpMatchArray | null = null;
  for (const re of PATTERNS) {
    m = core.match(re);
    if (m) break;
  }
  if (!m?.groups) {
    const numbers = core.match(/\d+(?:[.,]\d+)*/g) ?? [];
    if (numbers.length > 1 || /\s(?:and|dan|&|then|lepas tu)\s/.test(core)) return refuse("multiple", `Zeke drafts one payment at a time. ${HOW}`);
    if (numbers.length === 0) return refuse("amount", `How much? ${HOW}`);
    return refuse("unknown", `Zeke couldn't read that as a payment. ${HOW}`);
  }

  const g = m.groups;
  const who = g.who!;
  const toIsHandle = who.startsWith("@");
  const bare = who.replace(/^@/, "");
  if (NOT_PEOPLE.has(bare)) return refuse("recipient", `Who should get it? ${HOW}`);
  const handle = checkHandle(bare);
  if (!handle.ok) return refuse("recipient", toIsHandle ? `@${bare} isn't a valid handle: ${handle.reason}` : `Zeke couldn't tell who to pay. ${HOW}`);

  let amountSen: bigint;
  try {
    if (g.a !== undefined) amountSen = parseRinggit(g.a);
    else if (g.b !== undefined) amountSen = parseRinggit(g.b) + (g.bs !== undefined && !g.b.includes(".") ? BigInt(g.bs) : 0n);
    else if (g.c !== undefined) amountSen = BigInt(g.c);
    else amountSen = parseRinggit(g.d!);
  } catch {
    return refuse("amount", `That amount isn't valid. ${HOW}`);
  }
  if (g.bs !== undefined && g.b?.includes(".")) return refuse("amount", `That amount isn't valid. ${HOW}`);
  if (amountSen <= 0n) return refuse("amount", "The amount has to be more than RM 0.");
  if (amountSen > capSen) return refuse("over_limit", `Zeke can draft up to ${formatRinggit(capSen)} at a time. For more, use Send.`);

  return { ok: true, intent: { kind: "send", to: handle.handle, toIsHandle, amountSen, note } };
}
