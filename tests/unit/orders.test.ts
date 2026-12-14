import { describe, expect, it } from "vitest";
import { getAddressDecoder, getAddressEncoder, getI64Encoder, getU32Encoder, getU64Encoder } from "@solana/kit";
import { CartError, OrderStateError, canTransition, EXPIRY_GRACE_MS, ledgerDecision, priceCart, transition } from "@/lib/orders/state";
import { verifyPayment, type ExpectedPayment, type ObservedTransaction } from "@/lib/orders/verify";
import { DISCRIMINATOR } from "@/lib/solana/splash-pay";

const A = (n: number) => getAddressDecoder().decode(new Uint8Array(32).fill(n));

describe("order state machine", () => {
  it("only moves forward", () => {
    expect(canTransition("created", "paid")).toBe(true);
    expect(canTransition("pending", "paid")).toBe(true);
    expect(canTransition("paid", "created")).toBe(false);
    expect(canTransition("paid", "expired")).toBe(false);
    expect(canTransition("expired", "paid")).toBe(false);
    expect(() => transition("paid", "pending")).toThrow(OrderStateError);
  });
  it("treats repeats as no-ops", () => {
    expect(transition("paid", "paid")).toBe("paid");
  });
  it("decides from the ledger bit, and expires only after the grace with the bit clear", () => {
    const now = Date.UTC(2026, 11, 6, 12);
    const expiry = new Date(now - 1000);
    expect(ledgerDecision(true, expiry, now)).toBe("paid");
    expect(ledgerDecision(true, new Date(now - 3600_000), now)).toBe("paid");
    // Just past the intent's expiry: a payment may still be confirming.
    expect(ledgerDecision(false, expiry, now)).toBe("open");
    expect(ledgerDecision(false, new Date(now - EXPIRY_GRACE_MS - 1), now)).toBe("expired");
    expect(ledgerDecision(false, new Date(now + 60_000), now)).toBe("open");
    expect(ledgerDecision(false, null, now)).toBe("open");
  });
});

describe("priceCart", () => {
  const menu = [
    { id: "a", name: "Kopi O", priceMyrSen: 350, active: true },
    { id: "b", name: "Teh tarik", priceMyrSen: 400, active: true },
    { id: "c", name: "Old item", priceMyrSen: 100, active: false },
  ];
  it("prices from the menu, never the client", () => {
    const r = priceCart(
      [
        { itemId: "a", qty: 2 },
        { itemId: "b", qty: 1 },
      ],
      menu,
    );
    expect(r.totalSen).toBe(1100);
    expect(r.lines[0]).toMatchObject({ name: "Kopi O", lineSen: 700 });
  });
  it("refuses empty, unknown, inactive, duplicate and silly quantities", () => {
    expect(() => priceCart([], menu)).toThrow(CartError);
    expect(() => priceCart([{ itemId: "zz", qty: 1 }], menu)).toThrow(CartError);
    expect(() => priceCart([{ itemId: "c", qty: 1 }], menu)).toThrow(CartError);
    expect(() =>
      priceCart(
        [
          { itemId: "a", qty: 1 },
          { itemId: "a", qty: 1 },
        ],
        menu,
      ),
    ).toThrow(CartError);
    for (const qty of [0, -1, 1.5, 21]) expect(() => priceCart([{ itemId: "a", qty }], menu)).toThrow(CartError);
  });
});

describe("verifyPayment", () => {
  const PROGRAM = A(200);
  const want: ExpectedPayment = {
    programId: PROGRAM,
    onchainShop: A(2),
    orderSeq: 7,
    settleMint: A(4),
    settleAmountBase: 18_500_000n,
    settlementWallet: A(3),
    payer: A(1),
  };

  function event(over: Partial<{ shop: string; seq: number; payer: string; mint: string; amount: bigint; wallet: string }> = {}) {
    const e = getAddressEncoder();
    const parts: Uint8Array[] = [
      DISCRIMINATOR.orderPaidEvent,
      e.encode((over.shop ?? want.onchainShop) as never) as Uint8Array,
      getU32Encoder().encode(over.seq ?? want.orderSeq) as Uint8Array,
      e.encode((over.payer ?? want.payer) as never) as Uint8Array,
      e.encode((over.mint ?? want.settleMint) as never) as Uint8Array,
      getU64Encoder().encode(over.amount ?? want.settleAmountBase) as Uint8Array,
      getU64Encoder().encode(0n) as Uint8Array,
      e.encode((over.wallet ?? want.settlementWallet) as never) as Uint8Array,
      getI64Encoder().encode(1n) as Uint8Array,
    ];
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return `Program data: ${Buffer.from(out).toString("base64")}`;
  }

  function tx(eventLine: string, before: bigint, after: bigint, mint = want.settleMint): ObservedTransaction {
    return {
      err: null,
      logs: [`Program ${PROGRAM} invoke [1]`, eventLine, `Program ${PROGRAM} success`],
      preTokenBalances: [{ accountIndex: 3, mint, owner: want.settlementWallet, uiTokenAmount: { amount: before.toString() } }],
      postTokenBalances: [{ accountIndex: 3, mint, owner: want.settlementWallet, uiTokenAmount: { amount: after.toString() } }],
    };
  }

  it("accepts an exact payment", () => {
    expect(verifyPayment(tx(event(), 0n, 18_500_000n), want)).toEqual({ ok: true });
  });
  it("accepts an overpayment", () => {
    expect(verifyPayment(tx(event({ amount: 19_000_000n }), 5n, 19_000_005n), want)).toEqual({ ok: true });
  });
  it("rejects an underpayment by event", () => {
    expect(verifyPayment(tx(event({ amount: 18_499_999n }), 0n, 18_499_999n), want)).toMatchObject({ reason: "underpaid" });
  });
  it("rejects when the balance rose less than the bill", () => {
    expect(verifyPayment(tx(event(), 0n, 1_000n), want)).toMatchObject({ reason: "underpaid" });
  });
  it("rejects the wrong mint", () => {
    expect(verifyPayment(tx(event({ mint: A(9) }), 0n, 18_500_000n), want)).toMatchObject({ reason: "wrong-mint" });
  });
  it("rejects another order, another shop, another payer", () => {
    expect(verifyPayment(tx(event({ seq: 8 }), 0n, 18_500_000n), want)).toMatchObject({ reason: "wrong-order" });
    expect(verifyPayment(tx(event({ shop: A(5) }), 0n, 18_500_000n), want)).toMatchObject({ reason: "wrong-order" });
    expect(verifyPayment(tx(event({ payer: A(6) }), 0n, 18_500_000n), want)).toMatchObject({ reason: "wrong-payer" });
  });
  it("lets any wallet settle an open order, and still checks everything else", () => {
    // A payment QR: the intent carries the program's "any payer" pubkey, so the
    // order has no payer of its own and whoever scanned it is the payer.
    const anyone = { ...want, payer: null };
    expect(verifyPayment(tx(event({ payer: A(6) }), 0n, 18_500_000n), anyone)).toEqual({ ok: true });
    // The shop, the order number, the mint and the amount are all still signed
    // into the intent, so opening the payer opens nothing else.
    expect(verifyPayment(tx(event({ payer: A(6), seq: 8 }), 0n, 18_500_000n), anyone)).toMatchObject({ reason: "wrong-order" });
    expect(verifyPayment(tx(event({ payer: A(6), shop: A(5) }), 0n, 18_500_000n), anyone)).toMatchObject({ reason: "wrong-order" });
    expect(verifyPayment(tx(event({ payer: A(6), mint: A(9) }), 0n, 18_500_000n), anyone)).toMatchObject({ reason: "wrong-mint" });
    expect(verifyPayment(tx(event({ payer: A(6), amount: 18_499_999n }), 0n, 18_499_999n), anyone)).toMatchObject({ reason: "underpaid" });
    expect(verifyPayment(tx(event({ payer: A(6) }), 10n, 10n), anyone)).toMatchObject({ reason: "no-balance-change" });
  });
  it("rejects failed transactions and ones with no event", () => {
    expect(verifyPayment({ ...tx(event(), 0n, 18_500_000n), err: { InstructionError: [0, "x"] } }, want)).toMatchObject({
      reason: "failed",
    });
    expect(verifyPayment(tx("Program log: hi", 0n, 18_500_000n), want)).toMatchObject({ reason: "no-event" });
  });
  it("rejects when the shop's balance didn't move", () => {
    expect(verifyPayment(tx(event(), 10n, 10n), want)).toMatchObject({ reason: "no-balance-change" });
  });
});
