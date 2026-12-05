// Keypad amount entry (Send, G12). Strings in, integer sen out.

/** Apply one key to a ringgit amount string: max 2 decimals, 6 whole digits, no leading zeros. */
export function applyKey(value: string, key: string): string {
  if (key === "back") return value.slice(0, -1);
  if (key === ".") return value.includes(".") ? value : (value || "0") + ".";
  if (!/^\d$/.test(key)) return value;
  const [whole, frac] = value.split(".");
  if (frac !== undefined) return frac.length >= 2 ? value : value + key;
  if (whole === "0") return key;
  if ((whole ?? "").length >= 6) return value;
  return value + key;
}

/** "12.5" -> 1250n sen; "" -> 0n. */
export function amountToSen(value: string): bigint {
  if (!value) return 0n;
  const [w = "0", f = ""] = value.split(".");
  return BigInt(w || "0") * 100n + BigInt((f + "00").slice(0, 2));
}
