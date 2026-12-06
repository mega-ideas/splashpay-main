import "server-only";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { users } from "@/server/db/schema";
import { ApiError } from "@/server/errors";
import { FRESH_PROOF_MS, WALLET_PROOF_HEADER, decodeWalletProof, verifyWalletProof } from "@/lib/wallet-proof";
import { publicConfig } from "@/lib/config";

export const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** The site this request came to (what the browser put in the signed message). */
export function requestDomain(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  return forwarded || req.headers.get("host") || new URL(req.url).host;
}

/**
 * The wallet that signed this request's x-wallet-proof, or a 401. `fresh`
 * asks for one signed in the last 10 minutes (payout addresses, admin).
 */
export function requireWallet(req: Request, opts: { fresh?: boolean } = {}): string {
  const proof = decodeWalletProof(req.headers.get(WALLET_PROOF_HEADER));
  const ok =
    proof &&
    ADDRESS_RE.test(proof.wallet) &&
    verifyWalletProof(proof, { domain: requestDomain(req), network: publicConfig.cluster, maxAgeMs: opts.fresh ? FRESH_PROOF_MS : undefined });
  if (!ok) throw new ApiError(401, opts.fresh ? "Please confirm it's your wallet again." : "Please confirm it's your wallet first.");
  return proof.wallet;
}

/** The wallet that signed this request's x-wallet-proof, or null (no header or a bad one). */
export function optionalWallet(req: Request): string | null {
  try {
    return requireWallet(req);
  } catch {
    return null;
  }
}

/**
 * The users row for a wallet, created on first use. The identity binding is
 * the wallet signature, so privy_id holds "wallet:<address>" until the server
 * verifies Privy access tokens (needs PRIVY_APP_SECRET).
 */
export async function ensureUser(wallet: string) {
  const db = await getDb();
  const found = await db.select().from(users).where(eq(users.walletAddress, wallet)).limit(1);
  if (found[0]) return found[0];
  const row = { id: `usr_${randomUUID().replace(/-/g, "").slice(0, 20)}`, privyId: `wallet:${wallet}`, walletAddress: wallet };
  await db.insert(users).values(row).onConflictDoNothing();
  const again = await db.select().from(users).where(eq(users.walletAddress, wallet)).limit(1);
  if (!again[0]) throw new Error("could not create user");
  return again[0];
}
