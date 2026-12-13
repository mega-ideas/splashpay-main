// Zeke's words in English and Malay. Zeke answers in the language the person
// wrote in: a request that uses a Malay verb ("bayar", "hantar", ...) gets
// Malay replies, refusals and how-to text. Ringgit only, in both.
//
// Keep this table small and plain. Every Malay line here was written to match
// its English line one to one; change both together and have a Malay speaker
// read the Malay side before it ships.

import { fold } from "@/lib/zeke/injection";

export type Lang = "en" | "ms" | "id";

export const LANGS: readonly Lang[] = ["en", "ms", "id"];

/** What each language is called, in itself. */
export const LANG_NAME: Record<Lang, string> = {
  en: "English",
  ms: "Bahasa Melayu",
  id: "Bahasa Indonesia",
};

/** The short badge each language wears where there is no room for its name. */
export const LANG_TAG: Record<Lang, string> = { en: "EN", ms: "BM", id: "BI" };

/** The two-letter tag each language is asked for and spoken in. */
export const LANG_LOCALE: Record<Lang, string> = { en: "en-MY", ms: "ms-MY", id: "id-ID" };

const EN_VERBS = new Set(["pay", "send", "transfer", "give"]);
/** The Malay verbs the parser understands (parse.ts VERBS). Indonesian shares nearly all of them. */
export const MS_VERBS = new Set(["bayar", "bayarkan", "hantar", "hantarkan", "kirim", "kirimkan", "pindah", "pindahkan", "beri", "bagi"]);
// Without a verb (a refusal like "berapa?", or a question about spending),
// a few common Malay words decide.
const MS_HINTS = new Set(["tolong", "sila", "boleh", "kepada", "kpd", "untuk", "utk", "sebab", "abaikan", "arahan", "saya", "aku", "duit", "wang", "berapa", "semua", "terima", "kasih", "belanja", "perbelanjaan", "minggu"]);

/**
 * Words an Indonesian speaker uses that a Malaysian one does not. Malay and
 * Indonesian share almost every payment verb - "bayar" and "kirim" are the
 * same word in both - so the verb can never tell them apart, and only
 * vocabulary that genuinely differs is listed here. Anything used in both
 * ("duit", "tolong", "untuk", "ke") is deliberately left out: a word that
 * appears in both would make the guess worse, not better.
 */
const ID_ONLY = new Set([
  "bisa",
  "uang",
  "kamu",
  "nggak",
  "gak",
  "aja",
  "dong",
  "banget",
  "udah",
  "sudahkah",
  "silakan",
  "rekening",
  "toko",
  "struk",
  "gratis",
  "saldo",
  "tagihan",
  "pengeluaran",
  "mbak",
  "mas",
  "kak",
  "ribu",
]);

/**
 * Which language a request was written in. English is decided by its verb;
 * Malay and Indonesian are separated by vocabulary, and a request that could
 * be either is read as Malay, because that is where Splashz is used.
 */
export function detectLang(text: string): Lang {
  const words = fold(text ?? "").split(/[^a-z]+/).filter(Boolean);
  const verb = words.find((w) => EN_VERBS.has(w) || MS_VERBS.has(w));
  if (verb !== undefined && EN_VERBS.has(verb)) return "en";
  const malayish = verb !== undefined || words.some((w) => MS_HINTS.has(w) || ID_ONLY.has(w));
  if (!malayish) return "en";
  return words.some((w) => ID_ONLY.has(w)) ? "id" : "ms";
}

export function asLang(value: unknown): Lang {
  return value === "ms" ? "ms" : value === "id" ? "id" : "en";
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
  unknownHandle: (h: string) => `No Splashz user is @${h}.`,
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
  shareText: (amount: string, handle: string) => `Paid ${amount} to @${handle} with Splashz`,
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
  thinking: "Zeke is working on it…",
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
  unknownHandle: (h: string) => `Tiada pengguna Splashz dengan @${h}.`,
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
  shareText: (amount: string, handle: string) => `${amount} dibayar kepada @${handle} dengan Splashz`,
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
  thinking: "Zeke sedang mengusahakannya…",
  clearChat: "Kosongkan sembang",
  clearAsk: "Kosongkan sembang pada akaun ini? Draf dan bayaran anda kekal.",
  clearKeep: "Simpan",
  cleared: "Sembang dikosongkan.",
};

// Indonesian (14 Dec 2026). Written line for line against the English, the
// same way the Malay was, and deliberately not a copy of it: "wang" is
// "uang", "boleh" is "bisa", "hantar" is "kirim", "resit" is "struk", "baki"
// is "saldo", "kedai" is "toko". Amounts stay in ringgit, because that is
// what Splashz pays in wherever the person is writing from.
const id: typeof en = {
  how: "Coba tulis seperti “Bayar Aisyah RM50” atau “Kirim RM10 ke @aisyah”.",
  empty: () => `Beri tahu Zeke siapa yang harus dibayar dan berapa. ${id.how}`,
  tooLong: () => `Tulis satu permintaan singkat saja. ${id.how}`,
  hidden: "Permintaan itu mengandung karakter tersembunyi, jadi Zeke tidak membuat draf.",
  instruction: "Itu terbaca seperti perintah untuk Zeke, bukan pembayaran. Zeke hanya membuat draf pembayaran sederhana, dan Anda menyetujui setiap satu.",
  address: "Zeke tidak pernah membayar ke alamat dompet langsung. Pakai Send dengan @handle mereka, atau bayar orang yang pernah Anda kirimi.",
  currency: "Zeke hanya membuat draf dalam ringgit. Sebutkan jumlahnya seperti RM50.",
  negative: "Jumlah itu tidak valid. Pakai jumlah positif seperti RM50.",
  note: () => `Buat catatannya singkat, seperti “untuk makan malam”. ${id.how}`,
  multiple: () => `Zeke membuat draf satu pembayaran dalam satu waktu. ${id.how}`,
  howMuch: () => `Berapa jumlahnya? ${id.how}`,
  unknown: () => `Zeke tidak bisa membaca itu sebagai pembayaran. ${id.how}`,
  who: () => `Siapa yang harus menerimanya? ${id.how}`,
  badHandle: (h: string) => `@${h} bukan @handle yang valid. Pakai huruf, angka dan _ saja.`,
  unclearWho: () => `Zeke tidak bisa memastikan siapa yang harus dibayar. ${id.how}`,
  badAmount: () => `Jumlah itu tidak valid. ${id.how}`,
  zero: "Jumlahnya harus lebih dari RM 0.",
  overLimit: (cap: string) => `Zeke bisa membuat draf hingga ${cap} sekali jalan. Untuk lebih besar, pakai Send.`,
  self: "Itu Anda sendiri.",
  uploadNotSaved: (h: string) => `Dari foto atau berkas, Zeke hanya membayar orang yang pernah Anda kirimi. Untuk membayar @${h}, ketik @handle mereka.`,
  notSaved: (name: string) =>
    `${titleCase(name)} belum pernah Anda kirimi uang. Ketik @handle mereka untuk membayar orang baru; Anda akan memeriksa dompetnya sebelum ada yang berpindah.`,
  unknownHandle: (h: string) => `Tidak ada pengguna Splashz dengan @${h}.`,
  pickPerson: "Pilih seseorang dari daftar tersimpan Anda.",
  pickAmount: "Pilih jumlahnya.",
  expired: "Draf itu sudah kedaluwarsa. Minta lagi dan saya siapkan yang baru.",
  couldntDraft: "Zeke tidak bisa membuat draf itu.",
  couldntPrepare: "Tidak bisa menyiapkan pembayaran itu.",
  handleMoved: (h: string) => `@${h} sekarang mengarah ke dompet yang berbeda dari saat Zeke membuat draf ini. Konfirmasi dengan mereka, lalu pakai Send.`,
  payVerb: "Bayar",
  phaseOpen: "Siap Anda setujui",
  phaseSending: "Sedang dikirim…",
  phasePaid: "Dibayar",
  phaseCancelled: "Dibatalkan",
  phaseExpired: "Kedaluwarsa",
  paysIn: (symbol: string) => `Dibayar dengan ${symbol}`,
  free: "Gratis",
  expires: (time: string) => `berakhir ${time}`,
  withinLimit: (cap: string) => `Masih dalam batas ${cap} untuk tiap draf Zeke`,
  lowBalance: (amount: string) => `Saldo Anda tidak cukup untuk ${amount}.`,
  addMoney: "Tambah uang",
  sendingNote: "Sedang dikirim… akan kami tampilkan di sini begitu Solana mengonfirmasi.",
  sendingStale: "Solana masih belum melihat pembayaran ini. Kalau Solscan juga tidak menampilkannya, tidak ada yang berpindah dan Anda bisa membatalkan drafnya.",
  viewSolscan: "Lihat di Solscan",
  seeReceipt: "Lihat struk",
  shareText: (amount: string, handle: string) => `${amount} dibayar ke @${handle} dengan Splashz`,
  copied: "Tautan struk disalin",
  paidResult: (amount: string, handle: string, token: string | null) => `${amount} dibayar ke @${handle}${token ? ` · ${token}` : ""}`,
  cancelledResult: (amount: string, handle: string) => `Draf ${amount} ke @${handle} dibatalkan. Tidak ada yang berpindah.`,
  expiredResult: (amount: string, handle: string) => `Draf ${amount} ke @${handle} sudah kedaluwarsa. Tidak ada yang berpindah.`,
  failedResult: "Pembayaran itu tidak berhasil di Solana. Cek Solscan sebelum mencoba lagi.",
  readBill: "Baca foto tagihan",
  spendingChip: "Pengeluaran minggu ini",
  spendingNone: "Anda belum mengirim atau membayar apa pun minggu ini.",
  spendingTotal: (total: string, sent: string, paid: string) => `Minggu ini Anda mengeluarkan ${total}: ${sent} dikirim ke orang dan ${paid} dibayar di toko.`,
  spendingTop: "Terbesar minggu ini",
  spendingPartial: "Dari aktivitas terbaru Anda. Pembayaran tanpa harga ringgit tidak dihitung.",
  spendingError: "Zeke tidak bisa memuat aktivitas Anda. Coba lagi sebentar.",
  earnTitle: "Pindahkan USDC menganggur ke Earn",
  earnBody: (usdc: string, rate: string | null) =>
    `Anda punya ${usdc} USDC.${rate ? ` Jupiter Lend sekarang membayar ${rate} per tahun.` : ""} Bisa Anda tarik kapan saja.`,
  earnMove: "Pindahkan USDC",
  earnCompare: "Bandingkan vault",
  voiceOff: "Suara belum disiapkan di server ini. Ketik permintaan Anda saja.",
  uploadOff: "Membaca foto belum disiapkan di server ini. Ketik permintaan Anda saja.",
  example: "Contoh",
  listening: "Sedang mendengarkan…",
  thinking: "Zeke sedang mengerjakannya…",
  clearChat: "Bersihkan obrolan",
  clearAsk: "Bersihkan obrolan di akun ini? Draf dan pembayaran Anda tetap ada.",
  clearKeep: "Simpan saja",
  cleared: "Obrolan dibersihkan.",
};

export const ZEKE_TEXT: Record<Lang, typeof en> = { en, ms, id };

export const zekeText = (lang: Lang) => ZEKE_TEXT[lang];

/**
 * First-run examples. Typed and spoken examples must parse (a unit test runs
 * each through parseRequest); `name` is a saved contact when there is one.
 */
export function starterExamples(name = "Aisyah") {
  const n = titleCase(name);
  return {
    // The Indonesian examples carry a word Malay does not use ("uang"), so
    // tapping the BI card gives an Indonesian reply. A sentence that is
    // identical in both languages is read as Malay, which is right here but
    // would make the card a liar.
    type: { en: `Pay ${n} RM50`, ms: `Bayar ${n} RM50`, id: `Kirim uang RM50 ke ${n}` },
    say: {
      en: `Pay ${n} fifty ringgit for dinner`,
      ms: `Bayar ${n} lima puluh ringgit untuk makan`,
      id: `Kirim uang lima puluh ringgit ke ${n} untuk makan`,
    },
    upload: { en: "A photo of a bill or receipt", ms: "Gambar bil atau resit", id: "Foto tagihan atau struk" },
  };
}
