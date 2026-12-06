// What a scanned QR means. Splash Menus table QRs are plain links to
// /m/<shop>/t/<table> (the table may be "takeaway"); DuitNow QRs are EMVCo
// payloads (spec 5.6, coming soon); Solana Pay links start with "solana:".

export type ScanResult =
  | { kind: "menu"; path: string }
  | { kind: "duitnow" }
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
  // EMVCo: starts with payload format indicator "000201" and carries the
  // DuitNow AID (A0000006150001) in a merchant account template.
  if (/^000201/.test(text) && text.includes("A0000006150001")) return { kind: "duitnow" };
  if (BASE58_ADDRESS.test(text)) return { kind: "solana-address", address: text };
  return { kind: "unknown" };
}

/** The shop slug and table of a menu path from classifyScan. */
export function parseMenuPath(path: string): { shop: string; table: string } | null {
  const m = /^\/m\/([a-z0-9-]{1,32})\/t\/([A-Za-z0-9-]{1,8})$/.exec(path);
  return m ? { shop: m[1]!, table: m[2]! } : null;
}

/** Where the app goes for a scan, or null to stay and explain. */
export function scanDestination(r: ScanResult): string | null {
  if (r.kind === "menu") return r.path;
  if (r.kind === "duitnow") return "/scan/duitnow";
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
