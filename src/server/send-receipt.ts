import "server-only";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/server/db";
import { transfers, users } from "@/server/db/schema";
import { publicConfig } from "@/lib/config";
import { tokenByMint } from "@/lib/solana/tokens";
import { isTransferId, type SendReceiptPrivate, type SendReceiptPublic } from "@/lib/transfers/receipt";

// The lasting sent receipt (/receipt/send/[transferId]). The public part is
// what the chain already shows; handles and "drafted by Zeke" only go to the
// sender or receiver, after a wallet proof (see /api/send/[transferId]).

type TransferRow = typeof transfers.$inferSelect;

export async function getTransfer(id: string): Promise<TransferRow | null> {
  if (!isTransferId(id)) return null;
  const db = await getDb();
  const rows = await db.select().from(transfers).where(eq(transfers.id, id)).limit(1);
  return rows[0] ?? null;
}

export function publicReceipt(t: TransferRow): SendReceiptPublic {
  const token = tokenByMint(publicConfig.cluster, t.mint);
  return {
    id: t.id,
    txSig: t.txSig,
    from: t.fromUser,
    to: t.toUser,
    symbol: token?.symbol ?? "token",
    decimals: token?.decimals ?? 6,
    amountBase: t.amountBase.toString(),
    myrSen: t.myrSen === null ? null : String(t.myrSen),
    at: t.createdAt.toISOString(),
  };
}

/** The private part for `wallet`, or null if it's neither the sender nor the receiver. */
export async function privateReceipt(t: TransferRow, wallet: string): Promise<SendReceiptPrivate | null> {
  const role = t.fromUser === wallet ? "sender" : t.toUser === wallet ? "receiver" : null;
  if (!role) return null;
  const db = await getDb();
  const rows = await db
    .select({ address: users.walletAddress, handle: users.handle })
    .from(users)
    .where(inArray(users.walletAddress, [t.fromUser, t.toUser]));
  const handleOf = (a: string) => rows.find((r) => r.address === a)?.handle ?? null;
  return { role, fromHandle: handleOf(t.fromUser), toHandle: handleOf(t.toUser), via: t.via };
}
