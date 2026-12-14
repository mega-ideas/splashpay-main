// What a scanned QR means. Splash Menus table QRs are plain links to
// /m/<shop>/t/<table> (the table may be "takeaway"); national bank QRs
// (DuitNow, QRIS, PromptPay, QR Ph, PayNow, VietQR) are EMVCo payloads
// (spec 5.6, coming soon); Solana Pay links start with "solana:".

/** National bank QR networks in Southeast Asia, read but not payable yet. */
export const LOCAL_QR_NETWORKS = ["duitnow", "qris", "promptpay", "qrph", "paynow", "vietqr"] as const;
export type LocalQrNetwork = (typeof LOCAL_QR_NETWORKS)[number];

export const LOCAL_QR_INFO: Record<LocalQrNetwork, { name: string; country: string }> = {
  duitnow: { name: "DuitNow QR", country: "Malaysia" },
  qris: { name: "QRIS", country: "Indonesia" },
  promptpay: { name: "PromptPay", country: "Thailand" },
  qrph: { name: "QR Ph", country: "the Philippines" },
  paynow: { name: "PayNow", country: "Singapore" },
  vietqr: { name: "VietQR", country: "Vietnam" },
};

// Identifiers each network puts in an EMVCo merchant account template. Checked
// in this order; a QR carrying more than one goes to the first.
const LOCAL_QR_IDS: ReadonlyArray<[LocalQrNetwork, RegExp]> = [
  ["duitnow", /A0000006150001/],
  ["qris", /ID\.CO\.QRIS/i],
  ["promptpay", /A00000067701011[1-4]/],
  ["qrph", /com\.p2pqrpay|ph\.ppmi/i],
  ["paynow", /SG\.PAYNOW|SG\.SGQR|SG\.COM\.NETS/i],
  ["vietqr", /A000000727/],
];

export function parseLocalQrNetwork(v: string | null | undefined): LocalQrNetwork | null {
  return (LOCAL_QR_NETWORKS as readonly string[]).includes(v ?? "") ? (v as LocalQrNetwork) : null;
}

export type ScanResult =
  | { kind: "menu"; path: string }
  | { kind: "local-qr"; network: LocalQrNetwork }
  | { kind: "solana-pay"; request: "transfer" | "transaction" }
  | { kind: "solana-address"; address: string }
  | { kind: "unknown" };

const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function classifyScan(raw: string): ScanResult {
  const text = raw.trim();
  // Solana Pay: "solana:<recipient>?amount=…" is a transfer request,
  // "solana:https://…" a transaction request. Neither can be paid yet.
  if (/^solana:/i.test(text)) {
    let rest = text.slice("solana:".length).split("?")[0] ?? "";
    try {
      rest = decodeURIComponent(rest);
    } catch {
      return { kind: "unknown" };
    }
    if (/^https:\/\//i.test(rest)) return { kind: "solana-pay", request: "transaction" };
    if (BASE58_ADDRESS.test(rest)) return { kind: "solana-pay", request: "transfer" };
    return { kind: "unknown" };
  }
  try {
    const url = new URL(text);
    const m = /^\/m\/([a-z0-9-]{1,32})\/t\/([A-Za-z0-9-]{1,8})\/?$/.exec(url.pathname);
    // Only the path is used, so a link can never send the app to another site.
    if (m && (url.protocol === "https:" || url.protocol === "http:")) {
      return { kind: "menu", path: `/m/${m[1]}/t/${m[2]}` };
    }
  } catch {
    /* not a URL */
  }
  // EMVCo: starts with payload format indicator "000201" and carries a
  // network's identifier in a merchant account template.
  if (/^000201/.test(text)) {
    const hit = LOCAL_QR_IDS.find(([, id]) => id.test(text));
    if (hit) return { kind: "local-qr", network: hit[0] };
  }
  if (BASE58_ADDRESS.test(text)) return { kind: "solana-address", address: text };
  return { kind: "unknown" };
}

/**
 * The Solana Pay transaction request a payment QR carries, so a wallet that
 * has never met this app can pay one order.
 *
 * Spec rules this follows (Solana Pay v1.1, "Specification: Transaction
 * Request"):
 *   - the link is the pathname of a `solana:` URL;
 *   - it must decode to an ABSOLUTE HTTPS URL, so plain http://localhost is
 *     rejected by wallets and only a tunnel or a real domain works;
 *   - it is URL-encoded only when it carries query parameters. This one never
 *     does, so leaving it plain makes a shorter, less dense code - which is
 *     what gets scanned off a phone screen at a counter.
 */
export function payRequestUrl(origin: string, orderId: string): string {
  return `solana:${origin.replace(/\/$/, "")}/api/pay/${orderId}`;
}

/** The shop slug and table of a menu path from classifyScan. */
export function parseMenuPath(path: string): { shop: string; table: string } | null {
  const m = /^\/m\/([a-z0-9-]{1,32})\/t\/([A-Za-z0-9-]{1,8})$/.exec(path);
  return m ? { shop: m[1]!, table: m[2]! } : null;
}

/** Where the app goes for a scan, or null to stay and explain. */
export function scanDestination(r: ScanResult): string | null {
  if (r.kind === "menu") return r.path;
  if (r.kind === "local-qr") return r.network === "duitnow" ? "/scan/duitnow" : `/scan/local/${r.network}`;
  if (r.kind === "solana-pay") return `/scan/solana-pay?request=${r.request}`;
  if (r.kind === "solana-address") return "/scan/solana-pay?request=address";
  return null;
}

/** Distinct, non-empty codes in the order they were found. */
export function uniqueCodes(values: readonly string[]): string[] {
  const out: string[] = [];
  for (const v of values) {
    const t = v.trim();
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}
