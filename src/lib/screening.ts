// Sanctions screening for deposits, from the US Treasury's own list (OFAC
// SDN). Solana addresses appear in the list's remarks as
// "Digital Currency Address - SOL <address>". Pure, so tests can feed it text.

const SOL_RE = /Digital Currency Address - SOL ([1-9A-HJ-NP-Za-km-z]{32,44})/g;

export function extractSolAddresses(text: string): Set<string> {
  const out = new Set<string>();
  for (const m of text.matchAll(SOL_RE)) out.add(m[1]!);
  return out;
}

export const SCREENING_SOURCE = "US Treasury OFAC sanctions list";
