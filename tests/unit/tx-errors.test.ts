import { describe, expect, it } from "vitest";
import {
  buildTooOldToSign,
  EXPIRED_BLOCKHASH_MESSAGE,
  isExpiredBlockhash,
  PaymentWindowClosedError,
  SIGNING_WINDOW_MS,
  signingWindowClosed,
  STALE_BUILD_MESSAGE,
  WALLET_PATIENCE_MS,
  walletStopped,
} from "@/lib/client/tx-errors";

describe("spotting an expired payment window", () => {
  it("reads the RPC's own wording", () => {
    expect(isExpiredBlockhash(new Error("Transaction simulation failed: Blockhash not found"))).toBe(true);
  });

  it("reads the error code the RPC nests in data, as Privy hands it over", () => {
    // Shape taken from the real devnet failure: the useful word is buried
    // two levels down and never reaches the message a wallet shows.
    const err = Object.assign(new Error("Something went wrong"), {
      cause: { code: -32002, data: { err: "BlockhashNotFound", unitsConsumed: 0, logs: [] } },
    });
    expect(isExpiredBlockhash(err)).toBe(true);
  });

  it("reads the other names the libraries use", () => {
    expect(isExpiredBlockhash(new Error("block height exceeded"))).toBe(true);
    expect(isExpiredBlockhash(new Error("TransactionExpiredBlockheightExceededError"))).toBe(true);
  });

  it("is not fooled by a plain string or a nullish throw", () => {
    expect(isExpiredBlockhash("Blockhash not found")).toBe(true);
    expect(isExpiredBlockhash(null)).toBe(false);
    expect(isExpiredBlockhash(undefined)).toBe(false);
  });

  it("leaves every other failure alone, so only this one promises nothing moved", () => {
    // The whole point of telling them apart. A rejected signature, a dropped
    // connection or an on-chain error might have moved money; this must not
    // claim otherwise on their behalf.
    expect(isExpiredBlockhash(new Error("User rejected the request"))).toBe(false);
    expect(isExpiredBlockhash(new Error("Something went wrong"))).toBe(false);
    expect(isExpiredBlockhash(new Error("insufficient funds for rent"))).toBe(false);
    expect(isExpiredBlockhash(new Error("custom program error: 0x1771"))).toBe(false);
    expect(isExpiredBlockhash(new Error("Network request failed"))).toBe(false);
  });

  it("does not run off into a deeply nested or circular error", () => {
    const a: Record<string, unknown> = { message: "nope" };
    a.self = a;
    expect(() => isExpiredBlockhash(a)).not.toThrow();
    expect(isExpiredBlockhash(a)).toBe(false);
  });

  it("tells someone what happened without saying 'blockhash'", () => {
    expect(EXPIRED_BLOCKHASH_MESSAGE).not.toMatch(/blockhash/i);
    expect(EXPIRED_BLOCKHASH_MESSAGE).toMatch(/no money moved/i);
    expect(EXPIRED_BLOCKHASH_MESSAGE).toMatch(/try again/i);
  });
});

describe("the translated error every flow ends up showing", () => {
  it("carries the message a café customer can act on", () => {
    expect(new PaymentWindowClosedError(new Error("Blockhash not found")).message).toBe(EXPIRED_BLOCKHASH_MESSAGE);
  });

  it("is still recognised, though its own words give nothing away", () => {
    // The café flow re-checks after the wallet has translated, so this must
    // hold even though the message deliberately never says "blockhash".
    const translated = new PaymentWindowClosedError(new Error("Blockhash not found"));
    expect(translated.message).not.toMatch(/blockhash/i);
    expect(isExpiredBlockhash(translated)).toBe(true);
  });

  it("keeps the original for anyone debugging", () => {
    const original = new Error("Transaction simulation failed: Blockhash not found");
    expect(new PaymentWindowClosedError(original).cause).toBe(original);
  });

  it("finds the reason through a non-enumerable cause", () => {
    // `cause` is an own property but not enumerable, so walking values alone
    // would miss the only informative words in the chain.
    const wrapped = new Error("Something went wrong", { cause: new Error("BlockhashNotFound") });
    expect(Object.keys(wrapped)).not.toContain("cause");
    expect(isExpiredBlockhash(wrapped)).toBe(true);
  });
});

describe("when to stop offering a transaction for signing", () => {
  const T = 1_000_000;

  it("offers a fresh one", () => {
    expect(signingWindowClosed({ builtAt: T, now: T + 1_000, canRestart: true })).toBe(false);
  });

  it("still offers one right up to the window", () => {
    expect(signingWindowClosed({ builtAt: T, now: T + SIGNING_WINDOW_MS, canRestart: true })).toBe(false);
  });

  it("stops offering one past the window", () => {
    expect(signingWindowClosed({ builtAt: T, now: T + SIGNING_WINDOW_MS + 1, canRestart: true })).toBe(true);
  });

  it("stops well before the network would refuse it", () => {
    // The network honours a blockhash for roughly a minute. The point of the
    // gap is that the customer meets a fresh start, never the dead end.
    expect(SIGNING_WINDOW_MS).toBeLessThan(60_000);
  });

  it("says nothing once the wallet has it", () => {
    // Changing the sheet under a pending signature would misdescribe what was
    // already sent.
    expect(signingWindowClosed({ builtAt: T, now: T + 120_000, busy: true, canRestart: true })).toBe(false);
  });

  it("says nothing when there is no fresh start to offer", () => {
    expect(signingWindowClosed({ builtAt: T, now: T + 120_000, canRestart: false })).toBe(false);
  });

  it("says nothing before anything has been built", () => {
    expect(signingWindowClosed({ builtAt: null, now: T, canRestart: true })).toBe(false);
    expect(signingWindowClosed({ now: T, canRestart: true })).toBe(false);
  });

  it("says nothing before the clock has been read", () => {
    expect(signingWindowClosed({ builtAt: T, now: 0, canRestart: true })).toBe(false);
  });
});

describe("when to let someone off a stuck payment", () => {
  const T = 1_000_000;

  it("keeps them there while the wallet is still working", () => {
    expect(walletStopped({ busy: true, waitingSince: T, now: T + 1_000 })).toBe(false);
    expect(walletStopped({ busy: true, waitingSince: T, now: T + WALLET_PATIENCE_MS })).toBe(false);
  });

  it("lets them leave once the wallet has stopped answering", () => {
    // Without this the sheet is a trap: Cancel is disabled while paying, and
    // the wallet's own retry button re-sends a transaction that cannot land.
    expect(walletStopped({ busy: true, waitingSince: T, now: T + WALLET_PATIENCE_MS + 1 })).toBe(true);
  });

  it("asks nothing when no payment is in flight", () => {
    expect(walletStopped({ busy: false, waitingSince: T, now: T + 120_000 })).toBe(false);
  });

  it("waits rather than guess, before the clock has been read", () => {
    expect(walletStopped({ busy: true, waitingSince: 0, now: 120_000 })).toBe(false);
    expect(walletStopped({ busy: true, waitingSince: null, now: T })).toBe(false);
  });
});

describe("refusing to sign a stale build", () => {
  const T = 1_000_000;

  it("signs a fresh one", () => {
    expect(buildTooOldToSign(T, T + 1_000)).toBe(false);
    expect(buildTooOldToSign(T, T + SIGNING_WINDOW_MS)).toBe(false);
  });

  it("refuses one past the window", () => {
    expect(buildTooOldToSign(T, T + SIGNING_WINDOW_MS + 1)).toBe(true);
  });

  it("has nothing to say before anything is built", () => {
    // These flows call it on every confirm, including the first one, where a
    // true would block a payment that was never stale.
    expect(buildTooOldToSign(null, T)).toBe(false);
    expect(buildTooOldToSign(undefined, T)).toBe(false);
    expect(buildTooOldToSign(0, T)).toBe(false);
  });

  it("agrees with the sheet about when the window closes", () => {
    // Two routes to the same question - the café sheet asks before offering,
    // these flows ask before signing - so a build the sheet still offers must
    // never be one this refuses.
    const atEdge = T + SIGNING_WINDOW_MS;
    expect(signingWindowClosed({ builtAt: T, now: atEdge, canRestart: true })).toBe(false);
    expect(buildTooOldToSign(T, atEdge)).toBe(false);
    expect(signingWindowClosed({ builtAt: T, now: atEdge + 1, canRestart: true })).toBe(true);
    expect(buildTooOldToSign(T, atEdge + 1)).toBe(true);
  });

  it("tells someone what to do, without saying 'blockhash'", () => {
    expect(STALE_BUILD_MESSAGE).not.toMatch(/blockhash/i);
    expect(STALE_BUILD_MESSAGE).toMatch(/nothing has moved/i);
    expect(STALE_BUILD_MESSAGE).toMatch(/again/i);
  });
});
