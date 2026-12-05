import { timingSafeEqual } from "node:crypto";
import { scanDeposits, splashWalletsAmong } from "@/server/deposits";
import { serverEnv } from "@/server/env";
import { handle, json } from "@/server/http";
import { ADDRESS_RE } from "@/server/wallet-auth";

// Helius webhook: a transaction touched one of the watched addresses. We
// don't trust the payload for amounts; it only tells us which Splash wallets
// to scan now. Helius sends the secret we set in the Authorization header.

function authorized(req: Request): boolean {
  const secret = serverEnv().HELIUS_WEBHOOK_SECRET;
  const got = req.headers.get("authorization") ?? "";
  if (!secret) return false;
  const a = Buffer.from(got);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

function addressesIn(body: unknown): string[] {
  const found = new Set<string>();
  const walk = (v: unknown, depth: number) => {
    if (depth > 8 || found.size > 500) return;
    if (typeof v === "string") {
      if (ADDRESS_RE.test(v)) found.add(v);
    } else if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + 1);
    } else if (v && typeof v === "object") {
      // Any address-shaped value (enhanced or raw format); only Splash wallets among them are scanned.
      for (const x of Object.values(v)) walk(x, depth + 1);
    }
  };
  walk(body, 0);
  return [...found];
}

export async function POST(req: Request) {
  try {
    if (!serverEnv().HELIUS_WEBHOOK_SECRET) return json({ error: "Not set up yet: HELIUS_WEBHOOK_SECRET." }, { status: 503 });
    if (!authorized(req)) return json({ error: "Unauthorized." }, { status: 401 });
    const text = await req.text();
    if (text.length > 2_000_000) return json({ error: "Too large." }, { status: 413 });
    const wallets = await splashWalletsAmong(addressesIn(JSON.parse(text)));
    let added = 0;
    for (const w of wallets.slice(0, 20)) added += await scanDeposits(w, { force: true }).catch(() => 0);
    return json({ ok: true, wallets: wallets.length, added });
  } catch (e) {
    return handle(e);
  }
}
