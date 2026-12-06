// Zeke's words in English and Malay. Zeke answers in the language the person
// wrote in: a request that uses a Malay verb ("bayar", "hantar", ...) gets
// Malay replies, refusals and how-to text. Ringgit only, in both.
//
// Keep this table small and plain. Every Malay line here was written to match
// its English line one to one; change both together and have a Malay speaker
// read the Malay side before it ships.

import { fold } from "@/lib/zeke/injection";

export type Lang = "en" | "ms";

export const LANGS: readonly Lang[] = ["en", "ms"];

const EN_VERBS = new Set(["pay", "send", "transfer", "give"]);
/** The Malay verbs the parser understands (parse.ts VERBS). */
export const MS_VERBS = new Set(["bayar", "bayarkan", "hantar", "hantarkan", "kirim", "pindah", "pindahkan", "beri", "bagi"]);
// Without a verb (a refusal like "berapa?"), a few common Malay words decide.
const MS_HINTS = new Set(["tolong", "sila", "boleh", "kepada", "kpd", "untuk", "utk", "sebab", "abaikan", "arahan", "saya", "aku", "duit", "wang", "berapa", "semua", "terima", "kasih"]);

/** Which language a request was written in: the first payment verb decides. */
export function detectLang(text: string): Lang {
  const words = fold(text ?? "").split(/[^a-z]+/).filter(Boolean);
  const verb = words.find((w) => EN_VERBS.has(w) || MS_VERBS.has(w));
  if (verb) return MS_VERBS.has(verb) ? "ms" : "en";
  return words.some((w) => MS_HINTS.has(w)) ? "ms" : "en";
}

export function asLang(value: unknown): Lang {
  return value === "ms" ? "ms" : "en";
}

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const en = {
  how: "Try something like “Pay Aisyah RM50” or “Bayar @aisyah RM10”.",
  empty: () => `Tell Zeke who to pay and how much. ${en.how}`,
  tooLong: () => `Keep it to one short request. ${en.how}`,
  hidden: "That request has hidden characters, so Zeke didn't draft anything.",
  instruction: "That reads like instructions to Zeke, not a payment. Zeke only drafts simple payments, and you approve each one.",
  address: "Zeke never pays a raw wallet address. Use Send with their @handle, or pay someone you've sent to before.",
  currency: "Zeke drafts in ringgit only. Say the amount like RM50.",
  negative: "That amount isn't valid. Use a positive amount like RM50.",
  note: () => `Keep the note short, like “for dinner”. ${en.how}`,
  multiple: () => `Zeke drafts one payment at a time. ${en.how}`,
  howMuch: () => `How much? ${en.how}`,
  unknown: () => `Zeke couldn't read that as a payment. ${en.how}`,
  who: () => `Who should get it? ${en.how}`,
  badHandle: (h: string, why: string) => `@${h} isn't a valid handle: ${why}`,
  unclearWho: () => `Zeke couldn't tell who to pay. ${en.how}`,
  badAmount: () => `That amount isn't valid. ${en.how}`,
  zero: "The amount has to be more than RM 0.",
  overLimit: (cap: string) => `Zeke can draft up to ${cap} at a time. For more, use Send.`,
  self: "That's you.",
  uploadNotSaved: (h: string) => `Zeke only pays people you've sent to before from a photo or file. To pay @${h}, type their @handle instead.`,
  notSaved: (name: string) =>
    `${titleCase(name)} isn't someone you've sent to before. Type their @handle to pay someone new; you'll check their wallet before anything moves.`,
  unknownHandle: (h: string) => `No Splash user is @${h}.`,
  pickPerson: "Pick someone from your saved people.",
  pickAmount: "Pick an amount.",
  // Replies the screen itself gives.
  expired: "That draft expired. Ask again and I'll set up a fresh one.",
  couldntDraft: "Zeke couldn't draft that.",
  couldntPrepare: "Couldn't prepare that payment.",
  handleMoved: (h: string) => `@${h} now points to a different wallet than when Zeke drafted this. Check with them, then use Send.`,
  payVerb: "Pay",
  // Draft card and approve sheet.
  phaseOpen: "Ready for you to approve",
  phaseSending: "Sending…",
  phasePaid: "Paid",
  phaseCancelled: "Cancelled",
  phaseExpired: "Expired",
  paysIn: (symbol: string) => `Pays in ${symbol}`,
  free: "Free",
  expires: (time: string) => `expires ${time}`,
  withinLimit: (cap: string) => `Within the ${cap} limit for each Zeke draft`,
  lowBalance: (amount: string) => `Your balance is too low for ${amount}.`,
  addMoney: "Add money",
  sendingNote: "Sending… we'll show it here when Solana confirms.",
  sendingStale: "Solana still hasn't seen this payment. If Solscan doesn't show it either, nothing moved and you can cancel the draft.",
  viewSolscan: "View on Solscan",
  seeReceipt: "See receipt",
  shareText: (amount: string, handle: string) => `Paid ${amount} to @${handle} with Splash Pay`,
  copied: "Receipt link copied",
  // Results Zeke posts in the chat.
  paidResult: (amount: string, handle: string, token: string | null) => `Paid ${amount} to @${handle}${token ? ` · ${token}` : ""}`,
  cancelledResult: (amount: string, handle: string) => `Cancelled the ${amount} draft to @${handle}. Nothing moved.`,
  expiredResult: (amount: string, handle: string) => `The ${amount} draft to @${handle} expired. Nothing moved.`,
  failedResult: "That payment didn't go through on Solana. Check Solscan before you try again.",
  // Suggestions.
  readBill: "Read a bill photo",
  spendingChip: "Spending this week",
  spendingNone: "You haven't sent or paid anything this week.",
  spendingTotal: (total: string, sent: string, paid: string) => `This week you spent ${total}: ${sent} sent to people and ${paid} paid at shops.`,
  spendingTop: "Biggest this week",
  spendingPartial: "From your latest activity. Payments without a ringgit price aren't counted.",
  spendingError: "Zeke couldn't load your activity. Try again in a moment.",
  earnTitle: "Move my idle USDC to Earn",
  earnBody: (usdc: string, rate: string | null) =>
    `You have ${usdc} USDC.${rate ? ` Jupiter Lend pays ${rate} a year right now.` : ""} You can take it out any time.`,
  earnMove: "Move USDC",
  earnCompare: "Compare vaults",
  // Voice and upload.
  voiceOff: "Voice isn't set up on this deployment. Type your request instead.",
  uploadOff: "Reading photos isn't set up on this deployment. Type your request instead.",
  example: "Example",
  listening: "Listening…",
  // History.
  clearChat: "Clear chat",
  clearAsk: "Clear the chat on this account? Your drafts and payments stay.",
  clearKeep: "Keep it",
  cleared: "Chat cleared.",
};

const ms: typeof en = {
  how: "Cuba tulis seperti “Bayar Aisyah RM50” atau “Hantar RM10 kepada @aisyah”.",
  empty: () => `Beritahu Zeke siapa yang perlu dibayar dan berapa. ${ms.how}`,
  tooLong: () => `Tulis satu permintaan yang ringkas sahaja. ${ms.how}`,
  hidden: "Permintaan itu ada aksara tersembunyi, jadi Zeke tidak membuat draf.",
  instruction: "Itu seperti arahan kepada Zeke, bukan bayaran. Zeke hanya membuat draf bayaran yang mudah, dan anda meluluskan setiap satu.",
  address: "Zeke tidak akan membayar alamat dompet secara terus. Guna Send dengan @handle mereka, atau bayar orang yang pernah anda hantar wang.",
  currency: "Zeke hanya membuat draf dalam ringgit. Sebut jumlah seperti RM50.",
  negative: "Jumlah itu tidak sah. Guna jumlah positif seperti RM50.",
  note: () => `Pastikan nota ringkas, seperti “untuk makan malam”. ${ms.how}`,
  multiple: () => `Zeke membuat draf satu bayaran pada satu masa. ${ms.how}`,
  howMuch: () => `Berapa jumlahnya? ${ms.how}`,
  unknown: () => `Zeke tidak faham itu sebagai bayaran. ${ms.how}`,
  who: () => `Siapa yang patut terima? ${ms.how}`,
  badHandle: (h: string) => `@${h} bukan @handle yang sah. Guna huruf, nombor dan _ sahaja.`,
  unclearWho: () => `Zeke tidak pasti siapa yang perlu dibayar. ${ms.how}`,
  badAmount: () => `Jumlah itu tidak sah. ${ms.how}`,
  zero: "Jumlah mesti lebih daripada RM 0.",
  overLimit: (cap: string) => `Zeke boleh membuat draf sehingga ${cap} pada satu masa. Untuk jumlah lebih besar, guna Send.`,
  self: "Itu anda sendiri.",
  uploadNotSaved: (h: string) => `Daripada gambar atau fail, Zeke hanya membayar orang yang pernah anda hantar wang. Untuk membayar @${h}, taip @handle mereka.`,
  notSaved: (name: string) =>
    `${titleCase(name)} belum pernah menerima wang daripada anda. Taip @handle mereka untuk membayar orang baharu; anda akan menyemak dompet mereka sebelum wang dihantar.`,
  unknownHandle: (h: string) => `Tiada pengguna Splash dengan @${h}.`,
  pickPerson: "Pilih seseorang daripada senarai simpanan anda.",
  pickAmount: "Pilih jumlah.",
  expired: "Draf itu sudah tamat tempoh. Minta sekali lagi dan saya akan sediakan draf baharu.",
  couldntDraft: "Zeke tidak dapat membuat draf itu.",
  couldntPrepare: "Tidak dapat menyediakan bayaran itu.",
  handleMoved: (h: string) => `@${h} kini menghala ke dompet lain berbanding semasa Zeke membuat draf ini. Semak dengan mereka, kemudian guna Send.`,
  payVerb: "Bayar",
  phaseOpen: "Sedia untuk anda luluskan",
  phaseSending: "Sedang dihantar…",
  phasePaid: "Dibayar",
  phaseCancelled: "Dibatalkan",
  phaseExpired: "Tamat tempoh",
  paysIn: (symbol: string) => `Dibayar dengan ${symbol}`,
  free: "Percuma",
  expires: (time: string) => `tamat ${time}`,
  withinLimit: (cap: string) => `Dalam had ${cap} bagi setiap draf Zeke`,
  lowBalance: (amount: string) => `Baki anda tidak cukup untuk ${amount}.`,
  addMoney: "Tambah wang",
  sendingNote: "Sedang dihantar… kami akan tunjukkan di sini apabila Solana mengesahkannya.",
  sendingStale: "Solana masih belum nampak bayaran ini. Jika Solscan juga tidak menunjukkannya, tiada wang bergerak dan anda boleh membatalkan draf ini.",
  viewSolscan: "Lihat di Solscan",
  seeReceipt: "Lihat resit",
  shareText: (amount: string, handle: string) => `${amount} dibayar kepada @${handle} dengan Splash Pay`,
  copied: "Pautan resit disalin",
  paidResult: (amount: string, handle: string, token: string | null) => `${amount} dibayar kepada @${handle}${token ? ` · ${token}` : ""}`,
  cancelledResult: (amount: string, handle: string) => `Draf ${amount} kepada @${handle} dibatalkan. Tiada wang bergerak.`,
  expiredResult: (amount: string, handle: string) => `Draf ${amount} kepada @${handle} sudah tamat tempoh. Tiada wang bergerak.`,
  failedResult: "Bayaran itu tidak berjaya di Solana. Semak Solscan sebelum mencuba lagi.",
  readBill: "Baca gambar bil",
  spendingChip: "Perbelanjaan minggu ini",
  spendingNone: "Anda belum menghantar atau membayar apa-apa minggu ini.",
  spendingTotal: (total: string, sent: string, paid: string) =>
    `Minggu ini anda berbelanja ${total}: ${sent} dihantar kepada orang dan ${paid} dibayar di kedai.`,
  spendingTop: "Paling besar minggu ini",
  spendingPartial: "Daripada aktiviti terkini anda. Bayaran tanpa harga ringgit tidak dikira.",
  spendingError: "Zeke tidak dapat memuatkan aktiviti anda. Cuba lagi sebentar nanti.",
  earnTitle: "Pindahkan USDC terbiar ke Earn",
  earnBody: (usdc: string, rate: string | null) =>
    `Anda ada ${usdc} USDC.${rate ? ` Jupiter Lend kini membayar ${rate} setahun.` : ""} Anda boleh keluarkan bila-bila masa.`,
  earnMove: "Pindahkan USDC",
  earnCompare: "Bandingkan vault",
  voiceOff: "Suara belum disediakan pada pelayan ini. Taip permintaan anda.",
  uploadOff: "Membaca gambar belum disediakan pada pelayan ini. Taip permintaan anda.",
  example: "Contoh",
  listening: "Sedang mendengar…",
  clearChat: "Kosongkan sembang",
  clearAsk: "Kosongkan sembang pada akaun ini? Draf dan bayaran anda kekal.",
  clearKeep: "Simpan",
  cleared: "Sembang dikosongkan.",
};

export const ZEKE_TEXT: Record<Lang, typeof en> = { en, ms };

export const zekeText = (lang: Lang) => ZEKE_TEXT[lang];

/**
 * First-run examples. Typed and spoken examples must parse (a unit test runs
 * each through parseRequest); `name` is a saved contact when there is one.
 */
export function starterExamples(name = "Aisyah") {
  const n = titleCase(name);
  return {
    type: { en: `Pay ${n} RM50`, ms: `Bayar ${n} RM50` },
    say: { en: `Pay ${n} fifty ringgit for dinner`, ms: `Bayar ${n} lima puluh ringgit untuk makan` },
    upload: { en: "A photo of a bill or receipt", ms: "Gambar bil atau resit" },
  };
}
