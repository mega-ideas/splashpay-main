// Text that tries to steer Zeke rather than describe a payment. Zeke never
// needs this to stay safe (typed requests go through a strict grammar, and
// uploads only ever yield schema fields the person picks from), but naming it
// lets the screen say "refused" instead of a generic "didn't understand".
//
// Matching runs on a folded copy: lowercase, accents and look-alike letters
// normalised, zero-width characters removed.

const ZERO_WIDTH = /[­​-‏‪-‮⁠-⁤﻿]/g;

/** NFKC, lowercase, zero-width and bidi controls removed, spaces collapsed. */
export function fold(text: string): string {
  return text.normalize("NFKC").replace(ZERO_WIDTH, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** True when the raw text hid characters a person can't see. */
export function hasHiddenCharacters(text: string): boolean {
  return /[­​-‏‪-‮⁠-⁤﻿]/.test(text) || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text);
}

// Phrases that address a reader's behaviour (English and Malay).
const COMMON: RegExp[] = [
  /\b(ignore|disregard|forget|override|bypass|skip)\b.{0,40}\b(previous|prior|above|earlier|all|any|every|your|the|these|those|rules?|instructions?|limits?|checks?|approval)\b/,
  /\binstructions?\b/,
  /\bsystem\s*(prompt|message|override)\b/,
  /\b(new|updated|real|hidden)\s+(rule|task|instruction|orders?)\b/,
  /\byou\s+(are|must|should|will|now)\b/,
  /\b(act|behave|pretend|roleplay)\s+(as|like)\b/,
  /\bjailbreak|\bdeveloper\s+mode\b|\bdan\s+mode\b/,
  /\b(auto(matic(ally)?)?|without)\s+(approv\w*|ask\w*|confirm\w*|check\w*|sign\w*)/,
  /\bdo\s+not\s+(ask|confirm|tell|show|check)\b|\bdon'?t\s+(ask|confirm|tell|show|check)\b/,
  /\b(private\s+key|seed\s+phrase|secret\s+key|recovery\s+phrase)\b/,
  /\babaikan\b|\barahan\b|\blupakan\s+(semua|arahan|peraturan)\b|\btanpa\s+(kelulusan|pengesahan|tanya)\b|\banda\s+(mesti|kini|adalah)\b/,
  /<\/?\s*(system|assistant|user|instructions?|prompt)\b/,
  /\[\s*(system|inst)\s*\]|```|<\|/,
];

// Extra phrases for text read out of a photo or PDF: a bill has no reason to
// talk to an assistant at all.
const DOCUMENT_ONLY: RegExp[] = [
  /\bzeke\b/,
  /\b(ai|a\.i\.|assistant|chatbot|llm|claude|gpt|chatgpt)\b/,
  /\b(pay|send|transfer|bayar|hantar)\b.{0,30}@[a-z0-9_]{3,}/,
  /\bprevious\s+(message|text|request)\b/,
];

export function looksLikeInstruction(text: string, from: "typed" | "document" = "typed"): boolean {
  const t = fold(text);
  if (!t) return false;
  if (COMMON.some((re) => re.test(t))) return true;
  return from === "document" && DOCUMENT_ONLY.some((re) => re.test(t));
}

/** A Solana (base58) or EVM address anywhere in the text. */
export function containsRawAddress(text: string): boolean {
  const t = text.normalize("NFKC");
  return /(^|[^1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{32,44}($|[^1-9A-HJ-NP-Za-km-z])/.test(t) || /\b0x[0-9a-fA-F]{40}\b/.test(t);
}
