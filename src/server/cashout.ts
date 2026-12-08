import "server-only";
import { assertSpendable } from "@/server/deposits";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { exchangeAccts, transfers } from "@/server/db/schema";
import { ApiError } from "@/server/errors";
import { ensureUser } from "@/server/wallet-auth";
import { getFx } from "@/server/coingecko";
import { releaseHold, releaseOldestHold, reserveDailyCap, SEND_HOLD_MS, senToTokenBase } from "@/server/spend";
import { buildTokenTransfer, observeTransfer, resolveDestination } from "@/server/transfer";
import { EXCHANGES, checkCashOut, cleanMemo, last4, type ExchangeId } from "@/lib/cashout";
import { findLookalike, type KnownAddress } from "@/lib/lookalike";
import { knownTo } from "@/server/contacts";
import { publicConfig } from "@/lib/config";
import { tokenByMint, tokenBySymbol, type TokenSymbol } from "@/lib/solana/tokens";

// Cash out to my own Hata / BLOX (spec 5.3a). Saved addresses are the user's
// own exchange deposit addresses; the transfer goes straight there.

export interface ExchangeAccountView {
  id: string;
  exchange: ExchangeId;
  address: string;
  last4: string;
  memo: string | null;
  accepts: TokenSymbol[];
  firstSendDone: boolean;
}

function mainnetOnly() {
  if (publicConfig.cluster !== "mainnet-beta") {
    throw new ApiError(409, "Cash out works on mainnet only. Exchanges don't take devnet tokens.");
  }
}

function view(r: typeof exchangeAccts.$inferSelect): ExchangeAccountView {
  return {
    id: r.id,
    exchange: r.exchange,
    address: r.address,
    last4: last4(r.address),
    memo: r.memo,
    accepts: r.acceptedMints.map((m) => tokenByMint(publicConfig.cluster, m)?.symbol).filter((s): s is TokenSymbol => Boolean(s)),
    firstSendDone: r.firstSendDone,
  };
}

export async function listAccounts(wallet: string): Promise<ExchangeAccountView[]> {
  const user = await ensureUser(wallet);
  const db = await getDb();
  const rows = await db.select().from(exchangeAccts).where(eq(exchangeAccts.userId, user.id));
  return rows.map(view);
}

async function accountFor(wallet: string, exchange: ExchangeId) {
  const user = await ensureUser(wallet);
  const db = await getDb();
  const rows = await db
    .select()
    .from(exchangeAccts)
    .where(and(eq(exchangeAccts.userId, user.id), eq(exchangeAccts.exchange, exchange)))
    .limit(1);
  return { user, row: rows[0] ?? null };
}

/**
 * Addresses this wallet already uses: itself, its saved exchange addresses
 * and its contacts. A new payout address that imitates one of them is the
 * address-poisoning shape.
 */
export async function knownAddressesFor(wallet: string): Promise<KnownAddress[]> {
  const [accounts, contacts] = await Promise.all([listAccounts(wallet), knownTo(wallet, true)]);
  return [
    { address: wallet, label: "your Splashz wallet" },
    ...accounts.map((a) => ({ address: a.address, label: `your saved ${EXCHANGES[a.exchange].name} address` })),
    ...contacts.map((c) => ({ address: c.address, label: `@${c.handle}` })),
  ];
}

/**
 * Save (or replace) my deposit address for an exchange. A new address starts
 * with the first-send cap again. One that looks like an address the wallet
 * already uses is refused (409, with `lookalike`) until the user confirms.
 */
export async function saveAccount(
  wallet: string,
  input: { exchange: ExchangeId; address: string; memo?: string | null; acknowledged?: boolean },
): Promise<ExchangeAccountView> {
  mainnetOnly();
  const ex = EXCHANGES[input.exchange];
  let memo: string | null;
  try {
    memo = cleanMemo(input.memo);
  } catch {
    throw new ApiError(400, "That memo doesn't look right. Copy it from the deposit screen.");
  }
  if (ex.memo === "required" && !memo) throw new ApiError(400, `${ex.name} needs the memo from its deposit screen.`);
  if (input.address === wallet) throw new ApiError(400, "That's your Splashz wallet. Paste the deposit address from the exchange app.");

  const lookalike = findLookalike(input.address, await knownAddressesFor(wallet));
  if (lookalike && !input.acknowledged) {
    throw new ApiError(409, `This looks like ${lookalike.label}, but it's a different address. Check every character.`, { lookalike });
  }

  // Which of the exchange's tokens can this address receive?
  const accepted: string[] = [];
  let lastError: unknown = null;
  for (const symbol of ex.accepts) {
    const token = tokenBySymbol(publicConfig.cluster, symbol);
    if (!token) continue;
    try {
      await resolveDestination(input.address, token);
      accepted.push(token.mint);
    } catch (e) {
      lastError = e;
    }
  }
  if (accepted.length === 0) throw lastError instanceof ApiError ? lastError : new ApiError(400, "That address can't receive this exchange's tokens.");

  const { user, row } = await accountFor(wallet, input.exchange);
  const db = await getDb();
  if (row) {
    const changed = row.address !== input.address;
    await db
      .update(exchangeAccts)
      .set({ address: input.address, memo, acceptedMints: accepted, firstSendDone: changed ? false : row.firstSendDone })
      .where(eq(exchangeAccts.id, row.id));
  } else {
    // Two saves at once: the second becomes an update, and a new address
    // starts the small-first-send rule again.
    await db
      .insert(exchangeAccts)
      .values({
        id: `exa_${randomUUID().replace(/-/g, "").slice(0, 20)}`,
        userId: user.id,
        exchange: input.exchange,
        address: input.address,
        memo,
        acceptedMints: accepted,
      })
      .onConflictDoUpdate({
        target: [exchangeAccts.userId, exchangeAccts.exchange],
        set: { address: input.address, memo, acceptedMints: accepted, firstSendDone: false },
      });
  }
  const saved = await accountFor(wallet, input.exchange);
  return view(saved.row!);
}

function tokenOrThrow(symbol: TokenSymbol) {
  const t = tokenBySymbol(publicConfig.cluster, symbol);
  if (!t) throw new ApiError(400, `${symbol} isn't available on this network.`);
  return t;
}

export async function buildCashOut(wallet: string, input: { exchange: ExchangeId; symbol: TokenSymbol; amountSen: bigint }) {
  mainnetOnly();
  const { row } = await accountFor(wallet, input.exchange);
  const ex = EXCHANGES[input.exchange];
  if (!row) throw new ApiError(404, `Save your ${ex.name} deposit address first.`);
  const check = checkCashOut({
    cluster: publicConfig.cluster,
    exchange: input.exchange,
    symbol: input.symbol,
    amountSen: input.amountSen,
    firstSendDone: row.firstSendDone,
    memo: row.memo,
  });
  if (!check.ok) throw new ApiError(400, check.reason);
  const token = tokenOrThrow(input.symbol);
  if (!row.acceptedMints.includes(token.mint)) throw new ApiError(400, `That ${ex.name} address takes a different token. Save the ${token.symbol} deposit address.`);

  const fx = await getFx();
  const amountBase = senToTokenBase(token, input.amountSen, fx);
  await assertSpendable(wallet, token, amountBase);
  const dest = await resolveDestination(row.address, token);
  // Held against today's limit until it's recorded (or the hold runs out).
  const hold = await reserveDailyCap({ wallet, amountSen: input.amountSen, kind: "cashout", expiresAt: new Date(Date.now() + SEND_HOLD_MS), fx });
  const built = await buildTokenTransfer({ from: wallet, to: dest, token, amountBase, memo: row.memo }).catch(async (e: unknown) => {
    await releaseHold(hold).catch(() => undefined);
    throw e;
  });
  return {
    ...built,
    holdId: hold,
    account: view(row),
    symbol: token.symbol,
    decimals: token.decimals,
    amountBase: amountBase.toString(),
    amountSen: input.amountSen.toString(),
    createsAccount: dest.create,
    priceAsOf: fx.asOf.toISOString(),
  };
}

export async function recordCashOut(wallet: string, input: { exchange: ExchangeId; signature: string; symbol: TokenSymbol; amountBase: bigint }) {
  mainnetOnly();
  const { row } = await accountFor(wallet, input.exchange);
  if (!row) throw new ApiError(404, "No saved address for that exchange.");
  const token = tokenOrThrow(input.symbol);
  const dest = await resolveDestination(row.address, token);
  const seen = await observeTransfer(input.signature, { from: wallet, toOwner: dest.owner, mint: token.mint, amountBase: input.amountBase });
  if (seen.status === "pending") return { status: "pending" as const };
  if (!seen.check.ok) return { status: "rejected" as const, reason: seen.check.reason };
  const db = await getDb();
  const inserted = await db
    .insert(transfers)
    .values({ id: `tx_${input.signature}`, fromUser: wallet, toUser: row.address, mint: token.mint, amountBase: input.amountBase, txSig: input.signature, via: "cashout" })
    .onConflictDoNothing()
    .returning({ id: transfers.id });
  if (!row.firstSendDone) await db.update(exchangeAccts).set({ firstSendDone: true }).where(eq(exchangeAccts.id, row.id));
  // It counts as a transfer now (only the first time: recording is repeated while polling).
  if (inserted.length > 0) await releaseOldestHold(wallet, "cashout");
  return { status: "sent" as const, signature: input.signature, exchange: input.exchange, next: EXCHANGES[input.exchange].next };
}
