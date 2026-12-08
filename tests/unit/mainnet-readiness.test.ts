import { afterEach, describe, expect, it, vi } from "vitest";
import { address, type Instruction } from "@solana/kit";
import { MAX_TX_BYTES, SPONSOR_HEADROOM_BYTES, txSizeLimit, withPriorityFee, wireBytes } from "@/server/tx";
import { dropCloseAccount } from "@/server/jupiter";
import { shopListingCheck } from "@/lib/orders/pay";
import { shopReadiness, type OnchainShop } from "@/lib/solana/shop-admin";
import { networkFeeLabel } from "@/lib/fees";
import { __resetRateLimits, clientKey, rateLimit } from "@/server/rate-limit";

const TOKEN = address("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const TOKEN_2022 = address("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
const BUDGET = address("ComputeBudget111111111111111111111111111111");
const SWAP = address("JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4");
const ix = (programAddress: Instruction["programAddress"], first: number): Instruction => ({ programAddress, accounts: [], data: Uint8Array.from([first, 0]) });

describe("priority fee (mainnet only)", () => {
  it("adds a compute-unit price on mainnet, first", () => {
    const out = withPriorityFee([ix(SWAP, 1)], "mainnet-beta", 5_000n);
    expect(out).toHaveLength(2);
    expect(out[0]!.programAddress).toBe(BUDGET);
    expect(out[0]!.data?.[0]).toBe(3);
  });
  it("leaves devnet alone", () => {
    expect(withPriorityFee([ix(SWAP, 1)], "devnet", 5_000n)).toHaveLength(1);
  });
  it("never adds a second price when one is already there", () => {
    const has = [ix(BUDGET, 3), ix(SWAP, 1)];
    expect(withPriorityFee(has, "mainnet-beta", 5_000n)).toBe(has);
  });
  it("a compute-unit limit alone still gets a price", () => {
    expect(withPriorityFee([ix(BUDGET, 2), ix(SWAP, 1)], "mainnet-beta", 5_000n)).toHaveLength(3);
  });
});

describe("transaction size", () => {
  it("measures base64 wire bytes exactly", () => {
    for (const n of [1, 2, 3, 100, MAX_TX_BYTES, MAX_TX_BYTES + 1]) {
      expect(wireBytes(Buffer.alloc(n).toString("base64"))).toBe(n);
    }
  });

  it("keeps room for a sponsor fee payer (one key and one signature)", () => {
    expect(txSizeLimit(false)).toBe(1232);
    expect(txSizeLimit(true)).toBe(1232 - SPONSOR_HEADROOM_BYTES);
    expect(SPONSOR_HEADROOM_BYTES).toBe(32 + 64);
  });
});

describe("sponsored swaps keep token accounts open", () => {
  it("drops token CloseAccount (both token programs) and keeps the rest", () => {
    const out = dropCloseAccount([ix(TOKEN, 1), ix(SWAP, 9), ix(TOKEN, 9), ix(TOKEN_2022, 9), ix(TOKEN, 12)]);
    expect(out.map((i) => [i.programAddress, i.data?.[0]])).toEqual([
      [TOKEN, 1],
      [SWAP, 9],
      [TOKEN, 12],
    ]);
  });
});

describe("shop can receive the settle token", () => {
  const W = address("GJfHjE4qit2XcXzza8AUsmPS6n7bhW6H2MSsBW8T2cEj");
  const listed = { settlementWallet: W, status: "live" as const };
  it("checkout refuses when the shop has no settle-token account", () => {
    expect(shopListingCheck(listed, W, false)).toEqual({ ok: false, detail: "This shop's wallet can't receive payments yet" });
    expect(shopListingCheck(listed, W, true).ok).toBe(true);
    expect(shopListingCheck(listed, W).ok).toBe(true);
  });
  it("go-live readiness names the missing account", () => {
    const fake: OnchainShop = { shopId: new Uint8Array(32), settlementWallet: W, status: "live", isDemo: false, feeBps: 0, ledgerPages: 1, paidCount: 0n };
    const r = shopReadiness(fake, { settlementWallet: W, isDemo: false, settleAccountExists: false, settleSymbol: "MYRC" });
    expect(r.ready).toBe(false);
    expect(r.problems.join(" ")).toContain("no MYRC token account");
    expect(shopReadiness(fake, { settlementWallet: W, isDemo: false, settleAccountExists: true }).ready).toBe(true);
  });
});

describe("network fee copy", () => {
  it("only says Splash pays when fees are sponsored", () => {
    expect(networkFeeLabel(true)).toBe("Paid by Splashz");
    expect(networkFeeLabel(false)).toBe("Under RM 0.01, from your SOL");
  });
});

describe("rate limits", () => {
  afterEach(() => __resetRateLimits());
  it("allows the window's quota, then 429s, then recovers", () => {
    const t = 1_000_000;
    for (let i = 0; i < 10; i++) rateLimit("order", "w1", t + i);
    expect(() => rateLimit("order", "w1", t + 11)).toThrow(/Too many requests/);
    expect(() => rateLimit("order", "w2", t + 11)).not.toThrow();
    expect(() => rateLimit("order", "w1", t + 10 * 60_000 + 1)).not.toThrow();
  });
  it("keys visitors by forwarded address", () => {
    expect(clientKey(new Request("http://x", { headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1" } }))).toBe("1.2.3.4");
    expect(clientKey(new Request("http://x"))).toBe("unknown");
  });
});

describe("judge mode is devnet only", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });
  it("is off on mainnet even if the flag says true", async () => {
    vi.stubEnv("NEXT_PUBLIC_SOLANA_CLUSTER", "mainnet-beta");
    vi.stubEnv("NEXT_PUBLIC_JUDGE_MODE", "true");
    vi.resetModules();
    const { publicConfig } = await import("@/lib/config");
    expect(publicConfig.judgeMode).toBe(false);
  });
  it("stays on for devnet by default", async () => {
    vi.stubEnv("NEXT_PUBLIC_SOLANA_CLUSTER", "devnet");
    vi.stubEnv("NEXT_PUBLIC_JUDGE_MODE", "");
    vi.resetModules();
    const { publicConfig } = await import("@/lib/config");
    expect(publicConfig.judgeMode).toBe(true);
  });
});
