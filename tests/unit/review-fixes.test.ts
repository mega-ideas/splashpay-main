import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ATA_PROGRAM,
  COMPUTE_BUDGET_PROGRAM,
  JUPITER_SWAP_PROGRAM,
  SYSTEM_PROGRAM,
  TOKEN_2022_PROGRAM,
  TOKEN_PROGRAM,
  checkLendInstructions,
  checkQuote,
  checkSwapInstructions,
  tokenAccountAuthorities,
  type IxView,
} from "@/lib/solana/swap-checks";
import { draftAmountCovered } from "@/lib/zeke/draft";

// The pre-mainnet review fixes: what Splashz accepts from Jupiter before a
// user signs, the Zeke draft amount rule, and the daily-limit holds (against
// an in-memory Postgres with the real migrations).

const OWNER = "Sky1111111111111111111111111111111111111111";
const OTHER = "Evi1111111111111111111111111111111111111111";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const MYRC = "myrcAs6bpP2g5oGHZ3qpgrfZQAFkbo9KUHdqYDXMjGv";

const ix = (program: string, data: number[], accounts: Array<[string, boolean]> = [[OWNER, true]]): IxView => ({
  program,
  data,
  accounts: accounts.map(([address, signer]) => ({ address, signer })),
});

describe("checkQuote", () => {
  const want = { inputMint: USDC, outputMint: MYRC, swapMode: "ExactOut" as const, amount: 10_000_000n, slippageBps: 50 };
  const good = {
    inputMint: USDC,
    outputMint: MYRC,
    inAmount: "2400000",
    outAmount: "10000000",
    otherAmountThreshold: "2412000", // +0.5%
    swapMode: "ExactOut",
    slippageBps: 50,
  };

  it("accepts the quote that was asked for", () => {
    expect(checkQuote(good, want)).toBeNull();
    expect(checkQuote({ ...good, otherAmountThreshold: good.inAmount, slippageBps: 10 }, want)).toBeNull();
  });

  it("refuses other tokens, another mode or another amount", () => {
    expect(checkQuote({ ...good, inputMint: OTHER }, want)).toMatch(/different tokens/);
    expect(checkQuote({ ...good, outputMint: OTHER }, want)).toMatch(/different tokens/);
    expect(checkQuote({ ...good, swapMode: "ExactIn" }, want)).toMatch(/different kind/);
    expect(checkQuote({ ...good, outAmount: "9999999" }, want)).toMatch(/different amount/);
  });

  it("refuses wider slippage and a spending cap outside it", () => {
    expect(checkQuote({ ...good, slippageBps: 51 }, want)).toMatch(/slippage/);
    expect(checkQuote({ ...good, otherAmountThreshold: "2412002" }, want)).toMatch(/spending cap/);
    expect(checkQuote({ ...good, otherAmountThreshold: "2399999" }, want)).toMatch(/spending cap/);
  });

  it("refuses junk amounts", () => {
    expect(checkQuote({ ...good, inAmount: "-1" }, want)).toMatch(/bad amounts/);
    expect(checkQuote({ ...good, inAmount: "0" }, want)).toMatch(/bad amounts/);
    expect(checkQuote({ ...good, otherAmountThreshold: "1e9" }, want)).toMatch(/bad amounts/);
  });

  it("ExactIn: the minimum received must sit within the slippage", () => {
    const wantIn = { ...want, swapMode: "ExactIn" as const, amount: 2_400_000n };
    const q = { ...good, swapMode: "ExactIn", inAmount: "2400000", outAmount: "10000000", otherAmountThreshold: "9950000" };
    expect(checkQuote(q, wantIn)).toBeNull();
    expect(checkQuote({ ...q, otherAmountThreshold: "9940000" }, wantIn)).toMatch(/minimum/);
    expect(checkQuote({ ...q, otherAmountThreshold: "10000001" }, wantIn)).toMatch(/minimum/);
    expect(checkQuote({ ...q, inAmount: "2400001" }, wantIn)).toMatch(/different amount/);
  });
});

describe("checkSwapInstructions", () => {
  it("accepts Jupiter, compute budget, ATA create and SyncNative signed by the owner", () => {
    const ixs = [
      ix(COMPUTE_BUDGET_PROGRAM, [2, 0, 0, 0, 0]),
      ix(ATA_PROGRAM, [1]),
      ix(ATA_PROGRAM, []),
      ix(TOKEN_PROGRAM, [17], [[OTHER, false]]),
      ix(JUPITER_SWAP_PROGRAM, [9, 9, 9]),
    ];
    expect(checkSwapInstructions(ixs, OWNER)).toBeNull();
  });

  it("refuses another signer, another program, or token instructions beyond SyncNative", () => {
    expect(checkSwapInstructions([ix(JUPITER_SWAP_PROGRAM, [1], [[OTHER, true]])], OWNER)).toMatch(/another signer/);
    expect(checkSwapInstructions([ix(SYSTEM_PROGRAM, [2, 0, 0, 0])], OWNER)).toMatch(/program we don't expect/);
    expect(checkSwapInstructions([ix(TOKEN_PROGRAM, [4])], OWNER)).toMatch(/program we don't expect/);
    expect(checkSwapInstructions([ix(TOKEN_2022_PROGRAM, [6])], OWNER)).toMatch(/program we don't expect/);
    expect(checkSwapInstructions([ix(ATA_PROGRAM, [2])], OWNER)).toMatch(/account instruction/);
  });
});

describe("checkLendInstructions", () => {
  it("accepts ordinary instructions and closing an account back to the owner", () => {
    expect(checkLendInstructions([ix(TOKEN_PROGRAM, [3]), ix(TOKEN_PROGRAM, [9], [["acct", false], [OWNER, false], [OWNER, true]])], OWNER)).toBeNull();
    expect(checkLendInstructions([ix(SYSTEM_PROGRAM, [0, 0, 0, 0])], OWNER)).toBeNull(); // CreateAccount
  });

  it("refuses approvals, authority changes, closing to someone else, and SOL moves", () => {
    for (const tag of [4, 6, 13]) {
      expect(checkLendInstructions([ix(TOKEN_PROGRAM, [tag])], OWNER)).toMatch(/control/);
      expect(checkLendInstructions([ix(TOKEN_2022_PROGRAM, [tag])], OWNER)).toMatch(/control/);
    }
    expect(checkLendInstructions([ix(TOKEN_PROGRAM, [9], [["acct", false], [OTHER, false], [OWNER, true]])], OWNER)).toMatch(/someone else/);
    for (const tag of [1, 2, 10, 11]) {
      expect(checkLendInstructions([ix(SYSTEM_PROGRAM, [tag, 0, 0, 0])], OWNER)).toMatch(/move SOL/);
    }
  });
});

describe("tokenAccountAuthorities", () => {
  it("reads the owner and whether a delegate is set", () => {
    const data = new Uint8Array(165);
    data.fill(7, 32, 64);
    expect(tokenAccountAuthorities(data)).toEqual({ owner: data.subarray(32, 64), hasDelegate: false });
    data[72] = 1;
    expect(tokenAccountAuthorities(data)?.hasDelegate).toBe(true);
    expect(tokenAccountAuthorities(new Uint8Array(100))).toBeNull();
  });
});

describe("draftAmountCovered", () => {
  it("needs at least 98% of the draft's RM amount", () => {
    expect(draftAmountCovered(5000n, 5000n)).toBe(true);
    expect(draftAmountCovered(5000n, 4900n)).toBe(true);
    expect(draftAmountCovered(5000n, 4899n)).toBe(false);
    expect(draftAmountCovered(5000n, 0n)).toBe(false);
  });
});

// ---- Daily-limit holds (PGlite) ----

const db = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/server/db", async () => {
  const schema = await import("@/server/db/schema");
  return { getDb: async () => db.current, schema };
});
vi.mock("@/server/coingecko", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/coingecko")>()),
  getFx: async () => ({ myrPerUsdc: 400_000_000n, myrPerUsdt: 400_000_000n, usdcPegBps: 0, usdtPegBps: 0, asOf: new Date() }),
}));

describe("daily-limit holds", () => {
  // Devnet's limit is RM 1,500 (150,000 sen).
  const CAP = 150_000n;
  let n = 0;
  const wallet = () => `Wal${String(++n).padStart(41, "1")}`;
  const later = () => new Date(Date.now() + 5 * 60_000);

  beforeAll(async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const schema = await import("@/server/db/schema");
    const conn = drizzle(new PGlite(), { schema });
    await migrate(conn, { migrationsFolder: "drizzle" });
    db.current = conn;
  });

  beforeEach(() => vi.useRealTimers());

  it("holds up to the limit and refuses past it", async () => {
    const { reserveDailyCap, spentTodaySen } = await import("@/server/spend");
    const { getFx } = await import("@/server/coingecko");
    const w = wallet();
    await reserveDailyCap({ wallet: w, amountSen: 100_000n, kind: "send", expiresAt: later() });
    await expect(reserveDailyCap({ wallet: w, amountSen: 50_001n, kind: "send", expiresAt: later() })).rejects.toMatchObject({ status: 403 });
    await reserveDailyCap({ wallet: w, amountSen: 50_000n, kind: "cashout", expiresAt: later() });
    expect(await spentTodaySen(w, await getFx())).toBe(CAP);
  });

  it("parallel builds can't each pass the limit", async () => {
    const { reserveDailyCap } = await import("@/server/spend");
    const w = wallet();
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, () => reserveDailyCap({ wallet: w, amountSen: 40_000n, kind: "order", expiresAt: later() })),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3); // 3 x RM 400 = RM 1,200; a 4th would be RM 1,600
  });

  it("releasing or expiring a hold frees the amount", async () => {
    const { releaseHold, reserveDailyCap } = await import("@/server/spend");
    const w = wallet();
    const id = await reserveDailyCap({ wallet: w, amountSen: CAP, kind: "order", expiresAt: later() });
    await expect(reserveDailyCap({ wallet: w, amountSen: 1n, kind: "send", expiresAt: later() })).rejects.toMatchObject({ status: 403 });
    await releaseHold(id);
    await reserveDailyCap({ wallet: w, amountSen: CAP, kind: "send", expiresAt: new Date(Date.now() + 50) });
    await new Promise((r) => setTimeout(r, 80));
    await reserveDailyCap({ wallet: w, amountSen: CAP, kind: "send", expiresAt: later() });
  });

  it("closing the sheet gives back only your own unrecorded hold", async () => {
    const { keepHoldForDay, releaseOwnHold, reserveDailyCap, spentTodaySen } = await import("@/server/spend");
    const { getFx } = await import("@/server/coingecko");
    const fx = await getFx();
    const me = wallet();
    const other = wallet();
    const mine = await reserveDailyCap({ wallet: me, amountSen: 7_000n, kind: "send", expiresAt: later() });
    const theirs = await reserveDailyCap({ wallet: other, amountSen: 3_000n, kind: "send", expiresAt: later() });
    // Someone else's id does nothing.
    await releaseOwnHold(me, theirs);
    expect(await spentTodaySen(other, fx)).toBe(3_000n);
    await releaseOwnHold(me, mine);
    expect(await spentTodaySen(me, fx)).toBe(0n);
    // A hold already tied to a landed transaction stays.
    await reserveDailyCap({ wallet: me, amountSen: 5_000n, kind: "earn", expiresAt: later() });
    await keepHoldForDay({ wallet: me, amountSen: 5_000n, txSig: "6".repeat(88) });
    const { getDb } = await import("@/server/db");
    const { spendHolds } = await import("@/server/db/schema");
    const { eq } = await import("drizzle-orm");
    const [kept] = await (await getDb()).select({ id: spendHolds.id }).from(spendHolds).where(eq(spendHolds.wallet, me));
    await releaseOwnHold(me, kept!.id);
    expect(await spentTodaySen(me, fx)).toBe(5_000n);
  });

  it("releaseOldestHold drops one live build hold of that kind", async () => {
    const { releaseOldestHold, reserveDailyCap, spentTodaySen } = await import("@/server/spend");
    const { getFx } = await import("@/server/coingecko");
    const w = wallet();
    await reserveDailyCap({ wallet: w, amountSen: 1_000n, kind: "send", expiresAt: later() });
    await reserveDailyCap({ wallet: w, amountSen: 2_000n, kind: "send", expiresAt: later() });
    await reserveDailyCap({ wallet: w, amountSen: 4_000n, kind: "cashout", expiresAt: later() });
    await releaseOldestHold(w, "send");
    expect(await spentTodaySen(w, await getFx())).toBe(6_000n);
  });

  it("an Earn deposit is kept for the day once, by signature", async () => {
    const { keepHoldForDay, reserveDailyCap, spentTodaySen } = await import("@/server/spend");
    const { getFx } = await import("@/server/coingecko");
    const w = wallet();
    await reserveDailyCap({ wallet: w, amountSen: 10_000n, kind: "earn", expiresAt: later() });
    const sig = "5".repeat(88);
    expect(await keepHoldForDay({ wallet: w, amountSen: 10_000n, txSig: sig })).toBe(true);
    expect(await keepHoldForDay({ wallet: w, amountSen: 10_000n, txSig: sig })).toBe(false);
    // The build hold became the day hold: counted once.
    expect(await spentTodaySen(w, await getFx())).toBe(10_000n);
  });
});

describe("reporting a payment signature", () => {
  const PAYER = "Pay11111111111111111111111111111111111111111";
  const SIG = "3".repeat(88);
  const order = (id: string, seq: number, status: "created" | "paid") => ({
    id,
    shopId: "shp_review",
    table: "4",
    itemsJson: [],
    totalMyrSen: 1_000,
    orderSeq: seq,
    settleMint: MYRC,
    settleAmountBase: 10_000_000n,
    payer: PAYER,
    referencePubkey: `review:${seq}`,
    memo: `SPL-${id}`,
    status,
    intentExpiresAt: new Date(Date.now() + 5 * 60_000),
  });

  beforeAll(async () => {
    const schema = await import("@/server/db/schema");
    const conn = db.current as import("@/server/db").DB;
    await conn.insert(schema.shops).values({ id: "shp_review", slug: "review-cafe", name: "Review Cafe", walletAddress: OWNER, status: "live" });
    await conn.insert(schema.orders).values([order("ord_reviewopen", 1, "created"), order("ord_reviewpaid", 2, "paid")]);
  });

  it("only the payer can report, and a refused report changes nothing", async () => {
    const { verifyOrder } = await import("@/server/orders");
    await expect(verifyOrder("ord_reviewopen", { signature: SIG, wallet: OTHER })).rejects.toMatchObject({ status: 403 });
    await expect(verifyOrder("ord_reviewopen", { signature: "not-a-sig", wallet: PAYER })).rejects.toMatchObject({ status: 400 });
    const { getOrder } = await import("@/server/orders");
    const found = await getOrder("ord_reviewopen");
    expect(found?.order.status).toBe("created");
    expect(found?.order.pendingSig).toBeNull();
  });

  it("a paid order answers from the database", async () => {
    const { verifyOrder } = await import("@/server/orders");
    expect((await verifyOrder("ord_reviewpaid")).status).toBe("paid");
  });

  it("the route needs the payer's wallet proof to report a signature", async () => {
    const { POST } = await import("@/app/api/orders/[id]/verify/route");
    const res = await POST(
      new Request("http://localhost/api/orders/ord_reviewopen/verify", { method: "POST", body: JSON.stringify({ signature: SIG }) }),
      { params: Promise.resolve({ id: "ord_reviewopen" }) },
    );
    expect(res.status).toBe(401);
    const bad = await POST(new Request("http://localhost/api/orders/x/verify", { method: "POST", body: "{}" }), { params: Promise.resolve({ id: "../x" }) });
    expect(bad.status).toBe(404);
  });
});
