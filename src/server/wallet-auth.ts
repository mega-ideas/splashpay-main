import "server-only";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { users } from "@/server/db/schema";
import { ApiError } from "@/server/errors";
import { WALLET_PROOF_HEADER, decodeWalletProof, verifyWalletProof } from "@/lib/wallet-proof";

export const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** The wallet that signed this request's x-wallet-proof, or a 401. */
export function requireWallet(req: Request): string {
  const proof = decodeWalletProof(req.headers.get(WALLET_PROOF_HEADER));
  if (!proof || !ADDRESS_RE.test(proof.wallet) || !verifyWalletProof(proof)) {
    throw new ApiError(401, "Please confirm it's your wallet first.");
  }
  return proof.wallet;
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
