// "Request amount" on Receive: a Solana Pay transfer request URL
// (solana:<recipient>?amount=<decimal>&spl-token=<mint>&label=Splash).
// Any Solana Pay wallet reading the QR fills in the token and the amount;
// the payer still reviews and signs in their own wallet.

const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/**
 * Typed token amount ("12.5") to the canonical decimal Solana Pay wants:
 * no grouping, no exponent, no trailing zeros, at most `decimals` places.
 * Null if it isn't a positive amount.
 */
export function requestAmount(input: string, decimals: number): string | null {
  const s = input.trim().replace(/,/g, "");
  if (!/^\d{1,12}(\.\d+)?$/.test(s)) return null;
  const [w = "0", f = ""] = s.split(".");
  if (f.length > decimals) return null;
  const whole = BigInt(w).toString();
  const frac = f.replace(/0+$/, "");
  if (whole === "0" && frac === "") return null;
  return frac ? `${whole}.${frac}` : whole;
}

export function solanaPayRequestUrl(p: { address: string; amount: string; mint: string; label?: string }): string {
  if (!ADDRESS_RE.test(p.address)) throw new Error("bad recipient");
  if (!ADDRESS_RE.test(p.mint)) throw new Error("bad mint");
  if (!/^\d+(\.\d+)?$/.test(p.amount)) throw new Error("bad amount");
  return `solana:${p.address}?amount=${p.amount}&spl-token=${p.mint}&label=${encodeURIComponent(p.label ?? "Splashz")}`;
}
