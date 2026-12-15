import { MYR_PER_USDC, NOW } from "./api";
import { DEVNET_USDC, E2E_SHOP_WALLET } from "./addresses";

// Realistic answers for the café checkout routes (POST /api/orders/quote and
// POST /api/orders): the server's quotes need CoinGecko and a devnet
// simulation, so tests fake them. Shared by the café spec and the screenshots.

const usdc = { symbol: "USDC", mint: DEVNET_USDC, decimals: 6, tokenProgram: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", peg: "USD", name: "US dollar stablecoin (devnet)", badge: "var(--orb-blue)" };

const shopWallet = { ok: true, wallet: E2E_SHOP_WALLET, detail: "Shop wallet matches Splashz Menus listing" };

export function usdcQuote(totalSen: number) {
  // RM 12.50 / 4.19 = 2.983293 USDC.
  const base = String((BigInt(totalSen) * 10n ** 6n * 10n ** 8n) / BigInt(MYR_PER_USDC) / 100n);
  return {
    ok: true,
    totalSen,
    myrPerUsdc: MYR_PER_USDC,
    source: "CoinGecko",
    asOf: NOW(),
    stale: false,
    settle: { token: usdc, amountBase: base },
    pay: { token: usdc, estimateBase: base },
    payRateMicro: "4190000",
    swap: false,
    checks: [
      { ok: true, group: "price", label: "Price", detail: "Rate: 1 USDC = RM 4.19" },
      { ok: true, group: "price", label: "USDC peg", detail: "0.01% from US$1" },
      { ok: true, group: "liquidity", label: "Swap", detail: "No swap needed" },
    ],
  };
}

export function review(totalSen: number, lines: Array<{ itemId: string; name: string; qty: number; unitSen: number }> = []) {
  return {
    shop: { slug: "kopi-corner", name: "Kopi Corner", isDemo: true, table: "7" },
    lines: lines.map((l) => ({ ...l, lineSen: l.unitSen * l.qty })),
    totalSen,
    options: [
      { symbol: "MYRC", available: false, reason: "Not on devnet", quote: null },
      { symbol: "USDC", available: true, reason: null, quote: usdcQuote(totalSen) },
    ],
    shopWallet,
  };
}

/**
 * What POST /api/split answers (D53): one open order per person, with the
 * shares adding back up to the bill exactly - the same arithmetic the unit
 * tests pin, written out here so the sheet is driven by real-looking amounts.
 */
export function split(totalSen: number, ways: number, paid: number[] = []) {
  const base = Math.floor(totalSen / ways);
  const extra = totalSen % ways;
  return {
    groupId: "spl_e2e_1",
    ways,
    totalSen,
    shop: { slug: "kopi-corner", name: "Kopi Corner", isDemo: true, table: "7" },
    shares: Array.from({ length: ways }, (_, i) => ({
      orderId: `ord_e2e_share_${i + 1}`,
      index: i,
      label: `Share ${i + 1} of ${ways}`,
      shareSen: i < extra ? base + 1 : base,
      status: paid.includes(i) ? "paid" : "created",
    })),
    qrPayable: true,
    expiresAt: new Date(Date.now() + 120_000).toISOString(),
  };
}

export function checkout(totalSen: number, simulation: { ok: boolean; error: string | null } = { ok: true, error: null }) {
  const quote = usdcQuote(totalSen);
  return {
    orderId: "ord_e2e_1",
    orderSeq: 42,
    memo: "SPL-ord_e2e_1",
    shop: { slug: "kopi-corner", name: "Kopi Corner", isDemo: true, table: "7" },
    lines: [],
    quote,
    route: null,
    payAmountBase: quote.pay.estimateBase,
    shopWallet,
    transaction: { wire: "AAAA", simulation: { ...simulation, unitsConsumed: 41000, logs: [] }, lastValidBlockHeight: "1" },
    expiresAt: new Date(Date.now() + 120_000).toISOString(),
  };
}
