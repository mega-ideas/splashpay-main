// The person-to-person sent receipt (v7 SendPaid), shared by the Send
// success view and the lasting /receipt/send/[transferId] page.
//
// Two layers: on-chain facts anyone with the link can see (amount, token,
// short wallets, the transaction, the time), and the private part only the
// sender or receiver sees after proving their wallet (the @handles and
// whether Zeke drafted it).

export type TransferVia = "send" | "zeke" | "cashout";

/** transfers.id is "tx_<signature>". */
export const TRANSFER_ID_RE = /^tx_[1-9A-HJ-NP-Za-km-z]{64,90}$/;

export function isTransferId(id: string): boolean {
  return TRANSFER_ID_RE.test(id);
}

export function transferIdFor(signature: string): string {
  return `tx_${signature}`;
}

export function receiptPath(transferId: string): string {
  return `/receipt/send/${transferId}`;
}

/** "··n64U": the last 4 of a wallet, the way the app shows wallets elsewhere. */
export function shortWallet(address: string): string {
  return `··${address.slice(-4)}`;
}

/** On-chain facts: safe for anyone holding the link. */
export interface SendReceiptPublic {
  id: string;
  txSig: string | null;
  from: string;
  to: string;
  symbol: string;
  decimals: number;
  amountBase: string;
  /** RM value in sen at the time of the send, when it was stored. */
  myrSen: string | null;
  at: string;
}

/** What the sender or receiver sees on top, after a wallet proof. */
export interface SendReceiptPrivate {
  role: "sender" | "receiver";
  fromHandle: string | null;
  toHandle: string | null;
  via: TransferVia;
}

/** The "Drafted by" row value ("Zeke · approved by you"), shown to the sender only. */
export function draftedBy(via: TransferVia | null | undefined, role: "sender" | "receiver" | null): string | null {
  if (role !== "sender") return null;
  if (via === "zeke") return "Zeke · approved by you";
  return null;
}

/** "To" (or "From") cell: "@aisyah · ··n64U", or just the short wallet. */
export function partyLine(handle: string | null | undefined, address: string): string {
  return handle ? `@${handle} · ${shortWallet(address)}` : shortWallet(address);
}

/** "@aisyah sees it now. Saved to Recent activity." (sender, when we know their handle). */
export function seesItLine(toHandle: string | null | undefined, role: "sender" | "receiver" | null): string | null {
  if (role !== "sender") return null;
  return toHandle ? `@${toHandle} sees it now. Saved to Recent activity.` : "Saved to Recent activity.";
}

/** Share text: no handles, so a forwarded link doesn't name anyone. */
export function shareText(p: { rm: string | null; token: string; sent: boolean }): string {
  const what = p.rm ? `${p.rm} (${p.token})` : p.token;
  return `${p.sent ? "Sent" : "Received"} ${what} with Splash Pay, on Solana.`;
}
