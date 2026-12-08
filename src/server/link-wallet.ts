import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { deposits, linkRequests, linkedWallets, users } from "@/server/db/schema";
import { ApiError } from "@/server/errors";
import { ensureUser } from "@/server/wallet-auth";
import { LINK_CODE_RE, LINK_TTL_MS, checkLinkSignature, type LinkableWallet } from "@/lib/link-wallet";

// Link your own wallet (spec 5.3, D19). The Splash account asks for a
// one-time code; the wallet being linked signs a message naming that account
// and code, often from inside Phantom's own browser where the user isn't
// signed in to Splash. Deposits from a linked wallet need no "where from?".

/** Most open codes one account may hold at once. */
const MAX_OPEN = 5;

export interface LinkRequestView {
  code: string;
  account: string;
  expiresAt: string;
}

export async function createLinkRequest(wallet: string): Promise<LinkRequestView> {
  const user = await ensureUser(wallet);
  const db = await getDb();
  const open = await db
    .select({ id: linkRequests.id })
    .from(linkRequests)
    .where(and(eq(linkRequests.userId, user.id), isNull(linkRequests.usedAt), gt(linkRequests.expiresAt, new Date())));
  if (open.length >= MAX_OPEN) throw new ApiError(429, "Too many open link requests. Wait ten minutes and try again.");
  const code = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + LINK_TTL_MS);
  await db.insert(linkRequests).values({ id: code, userId: user.id, account: wallet, expiresAt });
  return { code, account: wallet, expiresAt: expiresAt.toISOString() };
}

async function requestFor(code: string) {
  if (!LINK_CODE_RE.test(code)) throw new ApiError(404, "That link isn't valid. Start again from Splashz.");
  const db = await getDb();
  const rows = await db.select().from(linkRequests).where(eq(linkRequests.id, code)).limit(1);
  const r = rows[0];
  if (!r) throw new ApiError(404, "That link isn't valid. Start again from Splashz.");
  return r;
}

/** Public: what the Phantom-browser page needs to build the message. No personal data. */
export async function getLinkRequest(code: string): Promise<{ account: string; expiresAt: string; status: "open" | "used" | "expired"; linked: string | null }> {
  const r = await requestFor(code);
  const status = r.usedAt ? "used" : r.expiresAt.getTime() < Date.now() ? "expired" : "open";
  return { account: r.account, expiresAt: r.expiresAt.toISOString(), status, linked: r.linkedAddress };
}

export async function completeLink(
  code: string,
  input: { address: string; issuedAt: string; signature: string; kind: LinkableWallet },
): Promise<{ address: string; account: string }> {
  if (input.kind !== "phantom") throw new ApiError(400, "Only Phantom can be linked for now.");
  const r = await requestFor(code);
  if (r.usedAt) {
    if (r.linkedAddress === input.address) return { address: input.address, account: r.account };
    throw new ApiError(409, "That link was already used. Start again from Splashz.");
  }
  if (r.expiresAt.getTime() < Date.now()) throw new ApiError(410, "That link has expired. Start again from Splashz.");
  // The message must have been signed after the code was issued.
  if (Date.parse(input.issuedAt) < r.createdAt.getTime() - 60_000) throw new ApiError(400, "That signature is older than the link. Try again.");

  const check = checkLinkSignature({ address: input.address, account: r.account, nonce: code, issuedAt: input.issuedAt, signature: input.signature });
  if (!check.ok) throw new ApiError(400, check.reason);

  const db = await getDb();
  const splash = await db.select({ id: users.id }).from(users).where(eq(users.walletAddress, input.address)).limit(1);
  if (splash[0] && splash[0].id !== r.userId) throw new ApiError(409, "That wallet is another Splashz account. Link a wallet of your own instead.");
  const existing = await db.select().from(linkedWallets).where(eq(linkedWallets.address, input.address)).limit(1);
  if (existing[0] && existing[0].userId !== r.userId) throw new ApiError(409, "That wallet is already linked to another Splashz account.");

  await db.transaction(async (tx) => {
    const used = await tx
      .update(linkRequests)
      .set({ usedAt: new Date(), linkedAddress: input.address })
      .where(and(eq(linkRequests.id, code), isNull(linkRequests.usedAt)))
      .returning({ id: linkRequests.id });
    if (used.length === 0) throw new ApiError(409, "That link was already used. Start again from Splashz.");
    if (!existing[0]) {
      await tx.insert(linkedWallets).values({
        id: `lw_${randomUUID().replace(/-/g, "").slice(0, 20)}`,
        userId: r.userId,
        address: input.address,
        kind: input.kind,
        proofSig: input.signature,
      });
    }
    // Earlier deposits from this wallet now have a known source.
    await tx
      .update(deposits)
      .set({ sourceKind: "linked" })
      .where(and(eq(deposits.userId, r.userId), eq(deposits.sourceAddress, input.address), isNull(deposits.sourceKind)));
  });
  return { address: input.address, account: r.account };
}

export interface LinkedWalletView {
  address: string;
  kind: string;
  linkedAt: string;
}

export async function listLinked(wallet: string): Promise<LinkedWalletView[]> {
  const db = await getDb();
  const u = await db.select({ id: users.id }).from(users).where(eq(users.walletAddress, wallet)).limit(1);
  if (!u[0]) return [];
  const rows = await db.select().from(linkedWallets).where(eq(linkedWallets.userId, u[0].id)).orderBy(desc(linkedWallets.linkedAt));
  return rows.map((w) => ({ address: w.address, kind: w.kind, linkedAt: w.linkedAt.toISOString() }));
}
