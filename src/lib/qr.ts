// What a scanned QR means. Splash Menus table QRs are plain links to
// /m/<shop>/t/<table>; DuitNow QRs are EMVCo payloads (spec 5.6, coming soon).

export type ScanResult =
  | { kind: "menu"; path: string }
  | { kind: "duitnow" }
  | { kind: "solana-address"; address: string }
  | { kind: "unknown" };

export function classifyScan(raw: string): ScanResult {
  const text = raw.trim();
  try {
    const url = new URL(text);
    const m = /^\/m\/([a-z0-9-]{1,32})\/t\/([A-Za-z0-9-]{1,8})\/?$/.exec(url.pathname);
    // Only the path is used, so a link can never send the app to another site.
    if (m && (url.protocol === "https:" || url.protocol === "http:")) return { kind: "menu", path: `/m/${m[1]}/t/${m[2]}` };
  } catch {
    /* not a URL */
  }
  // EMVCo: starts with payload format indicator "000201" and carries the
  // DuitNow AID (A0000006150001) in a merchant account template.
  if (/^000201/.test(text) && text.includes("A0000006150001")) return { kind: "duitnow" };
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(text)) return { kind: "solana-address", address: text };
  return { kind: "unknown" };
}
