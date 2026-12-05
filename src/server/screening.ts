import "server-only";
import { extractSolAddresses, SCREENING_SOURCE } from "@/lib/screening";

// Screens deposit sources against the US Treasury's OFAC SDN list. The list
// is public and free; Solana addresses sit in its remarks. We load the main
// list and its comments file (long remarks overflow there), keep them for a
// day, and fall back to the last good copy for up to a week. With no list at
// all the answer is "error": a deposit is never approved because the check
// couldn't run.

const BASE = "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports";
const FILES = ["SDN.CSV", "SDN_COMMENTS.CSV"];
const FRESH_MS = 24 * 60 * 60_000;
const LAST_GOOD_MS = 7 * 24 * 60 * 60_000;
const RETRY_MS = 5 * 60_000;

let list: { addresses: Set<string>; at: number } | null = null;
let lastFailure = 0;
let inflight: Promise<void> | null = null;

async function refresh(): Promise<void> {
  const texts = await Promise.all(
    FILES.map(async (f) => {
      const res = await fetch(`${BASE}/${f}`, { signal: AbortSignal.timeout(30_000), cache: "no-store", redirect: "follow" });
      if (!res.ok) throw new Error(`OFAC ${f} ${res.status}`);
      const text = await res.text();
      // A real export is megabytes; a tiny body is an error page, not a list.
      if (f === "SDN.CSV" && text.length < 100_000) throw new Error("OFAC list looks truncated");
      return text;
    }),
  );
  const addresses = new Set<string>();
  for (const t of texts) for (const a of extractSolAddresses(t)) addresses.add(a);
  list = { addresses, at: Date.now() };
}

async function current(): Promise<Set<string> | null> {
  const now = Date.now();
  const fresh = list && now - list.at < FRESH_MS;
  if (!fresh && now - lastFailure > RETRY_MS) {
    inflight ??= refresh()
      .catch(() => {
        lastFailure = Date.now();
      })
      .finally(() => {
        inflight = null;
      });
    await inflight;
  }
  if (list && Date.now() - list.at < LAST_GOOD_MS) return list.addresses;
  return null;
}

export type ScreenResult = "clear" | "flagged" | "error";

/** Screen one or more addresses that touched a deposit. Any hit flags it. */
export async function screenAddresses(addresses: Array<string | null | undefined>): Promise<ScreenResult> {
  const set = await current();
  if (!set) return "error";
  return addresses.some((a) => a && set.has(a)) ? "flagged" : "clear";
}

export function screeningInfo() {
  return { source: SCREENING_SOURCE, loadedAt: list ? new Date(list.at).toISOString() : null, solAddresses: list?.addresses.size ?? null };
}

/** For tests: drop the cached list. */
export function __resetScreening() {
  list = null;
  lastFailure = 0;
}
