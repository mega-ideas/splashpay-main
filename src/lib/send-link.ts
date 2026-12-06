// The /send link contract shared by Home, Recipients, Zeke and Assets:
// /send?to=<handle>&rm=<decimal RM, e.g. 50.00>&token=<USDC|USDT|MYRC>.
// Everything is a prefill: the Send screen still resolves the handle on the
// server and the user still reviews and signs.

import { normalizeHandle } from "@/lib/handles";
import type { TokenSymbol } from "@/lib/solana/tokens";

export const SEND_TOKENS: readonly TokenSymbol[] = ["USDC", "USDT", "MYRC"];

/** Largest amount the keypad can hold (6 whole digits). */
const MAX_KEYPAD_SEN = 999_999_99n;

export interface SendPrefill {
  to: string;
  /** Keypad string ("50", "12.5", "0.05"); "" when there's no usable amount. */
  amount: string;
  token: TokenSymbol | null;
}

const one = (v: string | string[] | null | undefined) => (typeof v === "string" ? v : "");

/** Sen to the string the keypad shows: "5000" -> "50", "1250" -> "12.50", "5" -> "0.05". */
export function senToKeypad(sen: bigint): string {
  if (sen <= 0n) return "";
  const whole = sen / 100n;
  const cents = sen % 100n;
  return cents === 0n ? whole.toString() : `${whole}.${cents.toString().padStart(2, "0")}`;
}

/** "50.00" -> 5000n; anything that isn't a plain RM amount with up to 2 places -> null. */
export function parseRmParam(raw: string): bigint | null {
  const s = raw.trim().replace(/,/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) return null;
  const [w = "0", f = ""] = s.split(".");
  const sen = BigInt(w) * 100n + BigInt((f + "00").slice(0, 2));
  return sen > 0n && sen <= MAX_KEYPAD_SEN ? sen : null;
}

export function parseTokenParam(raw: string): TokenSymbol | null {
  const s = raw.trim().toUpperCase();
  return (SEND_TOKENS as readonly string[]).includes(s) ? (s as TokenSymbol) : null;
}

/** Read `?to=&rm=&token=`; bad values are dropped, never guessed. */
export function parseSendPrefill(params: { to?: string | string[] | null; rm?: string | string[] | null; token?: string | string[] | null }): SendPrefill {
  const sen = parseRmParam(one(params.rm));
  return {
    to: normalizeHandle(one(params.to)).slice(0, 32),
    amount: sen === null ? "" : senToKeypad(sen),
    token: parseTokenParam(one(params.token)),
  };
}

/** Query string carrying a send prefill along (e.g. Send -> Recipients -> Send). */
export function sendQuery(p: { to?: string | null; rmSen?: bigint | null; token?: TokenSymbol | null }): string {
  const q = new URLSearchParams();
  if (p.to) q.set("to", normalizeHandle(p.to));
  if (p.rmSen && p.rmSen > 0n) q.set("rm", `${p.rmSen / 100n}.${(p.rmSen % 100n).toString().padStart(2, "0")}`);
  if (p.token) q.set("token", p.token);
  const s = q.toString();
  return s ? `?${s}` : "";
}

export function sendHref(p: { to?: string | null; rmSen?: bigint | null; token?: TokenSymbol | null }): string {
  return `/send${sendQuery(p)}`;
}
