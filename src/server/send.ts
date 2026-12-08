import "server-only";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { transfers, users } from "@/server/db/schema";
import { settleDraftBySignature } from "@/server/zeke/drafts";
import { ApiError } from "@/server/errors";
import { ensureUser } from "@/server/wallet-auth";
import { getFx } from "@/server/coingecko";
import { releaseHold, releaseOldestHold, reserveDailyCap, SEND_HOLD_MS, senToTokenBase, valueSen } from "@/server/spend";
import { assertSpendable } from "@/server/deposits";
import { buildTokenTransfer, observeTransfer, resolveDestination } from "@/server/transfer";
import { checkHandle, normalizeHandle } from "@/lib/handles";
import { publicConfig } from "@/lib/config";
import { dailyCapSen } from "@/lib/limits";
import { tokenBySymbol, type TokenSymbol } from "@/lib/solana/tokens";

// Send to a Splash user by @handle (spec 5.4). The recipient is resolved on
// the server, never from a pasted address, and the transfer goes wallet to
// wallet. A first-time recipient gets an extra check on the approve sheet.

export const SEND_MEMO = "Splash send";
/** One send can't exceed this, on top of the daily cap. */
export const MAX_SEND_SEN = 100_000n;

/** The most one send can be here: never more than today's whole limit. */
export function maxSendSen(): bigint {
  const cap = dailyCapSen(publicConfig.cluster);
  return cap < MAX_SEND_SEN ? cap : MAX_SEND_SEN;
}

export async function lookupHandle(input: string): Promise<{ handle: string; address: string } | null> {
  const h = normalizeHandle(input);
  if (!checkHandle(h).ok && h.length < 3) return null;
  const db = await getDb();
  const rows = await db
    .select({ handle: users.handle, address: users.walletAddress })
    .from(users)
    .where(eq(users.handle, h))
    .limit(1);
  const r = rows[0];
  return r?.handle && r.address ? { handle: r.handle, address: r.address } : null;
}

export async function handleOf(wallet: string): Promise<string | null> {
  const db = await getDb();
  const rows = await db.select({ handle: users.handle }).from(users).where(eq(users.walletAddress, wallet)).limit(1);
  return rows[0]?.handle ?? null;
}

export async function claimHandle(wallet: string, input: string): Promise<string> {
  const check = checkHandle(input);
  if (!check.ok) throw new ApiError(400, check.reason);
  const user = await ensureUser(wallet);
  if (user.handle === check.handle) return check.handle;
  const taken = await lookupHandle(check.handle);
  if (taken && taken.address !== wallet) throw new ApiError(409, `@${check.handle} is taken.`);
  const db = await getDb();
  try {
    await db.update(users).set({ handle: check.handle }).where(eq(users.id, user.id));
  } catch {
    throw new ApiError(409, `@${check.handle} is taken.`);
  }
  return check.handle;
}

/** People this wallet has sent to before, newest first (for the avatar row and the first-time check). */
export async function contactsOf(wallet: string, limit = 8): Promise<Array<{ handle: string; address: string }>> {
  const db = await getDb();
  const recent = await db
    .select({ to: transfers.toUser })
    .from(transfers)
    .where(eq(transfers.fromUser, wallet))
    .orderBy(desc(transfers.createdAt))
    .limit(50);
  const order = [...new Set(recent.map((r) => r.to))];
  if (order.length === 0) return [];
  const known = await db
    .select({ handle: users.handle, address: users.walletAddress })
    .from(users)
    .where(and(inArray(users.walletAddress, order), isNotNull(users.handle)));
  const byAddr = new Map(known.map((k) => [k.address!, k.handle!]));
  return order.filter((a) => byAddr.has(a)).slice(0, limit).map((a) => ({ handle: byAddr.get(a)!, address: a }));
}

async function hasSentTo(from: string, to: string): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .select({ id: transfers.id })
    .from(transfers)
    .where(and(eq(transfers.fromUser, from), eq(transfers.toUser, to)))
    .limit(1);
  return rows.length > 0;
}

function token(symbol: TokenSymbol) {
  const t = tokenBySymbol(publicConfig.cluster, symbol);
  if (!t) throw new ApiError(400, `${symbol} isn't available on this network.`);
  return t;
}

export async function buildSend(input: {
  from: string;
  toHandle: string;
  symbol: TokenSymbol;
  amountSen: bigint;
  /** The wallet the handle must still belong to (a Zeke draft), and what to say if it moved. */
  expect?: { address: string; moved: string };
}) {
  if (input.amountSen <= 0n) throw new ApiError(400, "Enter an amount.");
  const max = maxSendSen();
  if (input.amountSen > max) throw new ApiError(400, `One send can be up to RM ${(Number(max) / 100).toLocaleString("en-MY")}.`);
  const to = await lookupHandle(input.toHandle);
  if (!to) throw new ApiError(404, "No Splashz user with that handle.");
  if (input.expect && to.address !== input.expect.address) throw new ApiError(409, input.expect.moved);
  if (to.address === input.from) throw new ApiError(400, "That's you.");
  const t = token(input.symbol);
  const fx = await getFx();
  const amountBase = senToTokenBase(t, input.amountSen, fx);
  await assertSpendable(input.from, t, amountBase);
  const dest = await resolveDestination(to.address, t);
  // Held against today's limit until it's recorded (or the hold runs out).
  const hold = await reserveDailyCap({ wallet: input.from, amountSen: input.amountSen, kind: "send", expiresAt: new Date(Date.now() + SEND_HOLD_MS), fx });
  const built = await buildTokenTransfer({ from: input.from, to: dest, token: t, amountBase, memo: SEND_MEMO }).catch(async (e: unknown) => {
    await releaseHold(hold).catch(() => undefined);
    throw e;
  });
  return {
    ...built,
    holdId: hold,
    to,
    symbol: t.symbol,
    mint: t.mint,
    decimals: t.decimals,
    amountBase: amountBase.toString(),
    amountSen: input.amountSen.toString(),
    firstTime: !(await hasSentTo(input.from, to.address)),
    createsAccount: dest.create,
    priceAsOf: fx.asOf.toISOString(),
  };
}

export async function recordSend(input: {
  signature: string;
  from: string;
  toHandle: string;
  /** The wallet the send was built for. The handle may have moved since; the chain shows where the money went. */
  toAddress?: string;
  symbol: TokenSymbol;
  amountBase: bigint;
  /** Set when the send came from a Zeke draft: the draft closes in the same step. */
  draftId?: string;
}) {
  const looked = input.toAddress ? null : await lookupHandle(input.toHandle);
  const toAddress = input.toAddress ?? looked?.address;
  if (!toAddress) throw new ApiError(404, "No Splashz user with that handle.");
  // The handle as it was when the send was built, for the receipt.
  const to = { handle: normalizeHandle(input.toHandle), address: toAddress };
  const t = token(input.symbol);
  const seen = await observeTransfer(input.signature, { from: input.from, toOwner: to.address, mint: t.mint, amountBase: input.amountBase });
  if (seen.status === "pending") return { status: "pending" as const };
  if (!seen.check.ok) return { status: "rejected" as const, reason: seen.check.reason };
  const db = await getDb();
  const fx = await getFx().catch(() => null);
  const amountSen = fx ? valueSen(t, input.amountBase, fx) : null;
  const transferId = `tx_${input.signature}`;
  const inserted = await db
    .insert(transfers)
    .values({
      id: transferId,
      fromUser: input.from,
      toUser: to.address,
      mint: t.mint,
      amountBase: input.amountBase,
      txSig: input.signature,
      via: input.draftId ? "zeke" : "send",
      myrSen: amountSen === null ? null : Number(amountSen),
    })
    .onConflictDoNothing()
    .returning({ id: transfers.id });
  // It counts as a transfer now (only the first time: recording is repeated while polling).
  if (inserted.length > 0) await releaseOldestHold(input.from, "send");
  if (input.draftId) await settleDraftBySignature(input.from, input.draftId, input.signature, to.address, { mint: t.mint, amountBase: input.amountBase });
  return {
    status: "sent" as const,
    to,
    transferId,
    signature: input.signature,
    amountSen: amountSen === null ? null : amountSen.toString(),
  };
}
