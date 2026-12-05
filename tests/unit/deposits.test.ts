import { describe, expect, it } from "vitest";
import { incomingTransfers, signersOf, type ParsedTokenBalance, type ParsedTransaction } from "@/lib/deposits/parse";
import { CHECK_WINDOW_MS, checkSpendable, depositState, isUsable, shouldScreen } from "@/lib/deposits/status";

const OWNER = "CJgNr76mw4yX4ED6LabDQjKdn64x7d4ySzVDLUgdCX7T";
const FRIEND = "H6s2A9QosWHnPxe2kPZV3Luop6YVqx3TNdYqzgR1n64U";
const OTHER = "6F9wpXF32Xft8jEKLHawJj2XYNrQ5kkXNMB7d5jvNdY5";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const MYRC = "myrcAs6bpP2g5oGHZ3qpgrfZQAFkbo9KUHdqYDXMjGv";

const bal = (accountIndex: number, mint: string, owner: string, amount: string): ParsedTokenBalance => ({ accountIndex, mint, owner, uiTokenAmount: { amount } });

function tx(opts: {
  signers: string[];
  pre: ParsedTokenBalance[];
  post: ParsedTokenBalance[];
  err?: unknown;
}): ParsedTransaction {
  return {
    meta: { err: opts.err ?? null, preTokenBalances: opts.pre, postTokenBalances: opts.post },
    transaction: { message: { accountKeys: [...opts.signers.map((pubkey) => ({ pubkey, signer: true })), { pubkey: OWNER, signer: false }] } },
  };
}

describe("incoming transfers", () => {
  it("finds money someone else sent, and who sent it", () => {
    const t = tx({
      signers: [FRIEND],
      pre: [bal(1, USDC, FRIEND, "9000000"), bal(2, USDC, OWNER, "1000000")],
      post: [bal(1, USDC, FRIEND, "4000000"), bal(2, USDC, OWNER, "6000000")],
    });
    expect(incomingTransfers(t, OWNER)).toEqual([{ mint: USDC, amountBase: 5_000_000n, source: FRIEND }]);
  });

  it("counts a brand-new token account (no pre balance) as incoming", () => {
    const t = tx({ signers: [FRIEND], pre: [bal(1, MYRC, FRIEND, "20000000")], post: [bal(1, MYRC, FRIEND, "0"), bal(2, MYRC, OWNER, "20000000")] });
    expect(incomingTransfers(t, OWNER)).toEqual([{ mint: MYRC, amountBase: 20_000_000n, source: FRIEND }]);
  });

  it("ignores anything the owner signed (their own swap, Earn withdrawal or payment)", () => {
    const t = tx({ signers: [OWNER], pre: [bal(2, USDC, OWNER, "0")], post: [bal(2, USDC, OWNER, "5000000")] });
    expect(incomingTransfers(t, OWNER)).toEqual([]);
  });

  it("ignores failed transactions and ones without meta", () => {
    const failed = tx({ signers: [FRIEND], pre: [], post: [bal(2, USDC, OWNER, "5")], err: { InstructionError: [0, "Custom"] } });
    expect(incomingTransfers(failed, OWNER)).toEqual([]);
    expect(incomingTransfers({ meta: null, transaction: { message: { accountKeys: [] } } }, OWNER)).toEqual([]);
  });

  it("ignores balances that went down or didn't change", () => {
    const t = tx({ signers: [FRIEND], pre: [bal(2, USDC, OWNER, "5000000")], post: [bal(2, USDC, OWNER, "5000000")] });
    expect(incomingTransfers(t, OWNER)).toEqual([]);
  });

  it("names the wallet whose balance fell most as the source", () => {
    const t = tx({
      signers: [OTHER],
      pre: [bal(1, USDC, FRIEND, "10000000"), bal(3, USDC, OTHER, "1000000"), bal(2, USDC, OWNER, "0")],
      post: [bal(1, USDC, FRIEND, "2000000"), bal(3, USDC, OTHER, "0"), bal(2, USDC, OWNER, "9000000")],
    });
    expect(incomingTransfers(t, OWNER)[0]!.source).toBe(FRIEND);
  });

  it("has no source when nobody's balance of that token fell (a mint)", () => {
    const t = tx({ signers: [OTHER], pre: [], post: [bal(2, USDC, OWNER, "1000000")] });
    expect(incomingTransfers(t, OWNER)).toEqual([{ mint: USDC, amountBase: 1_000_000n, source: null }]);
  });

  it("reports each token separately", () => {
    const t = tx({
      signers: [FRIEND],
      pre: [bal(1, USDC, FRIEND, "5"), bal(4, MYRC, FRIEND, "7")],
      post: [bal(1, USDC, FRIEND, "0"), bal(4, MYRC, FRIEND, "0"), bal(2, USDC, OWNER, "5"), bal(5, MYRC, OWNER, "7")],
    });
    expect(incomingTransfers(t, OWNER).map((i) => i.mint).sort()).toEqual([MYRC, USDC].sort());
  });

  it("skips balances with no owner or a malformed amount", () => {
    const t = tx({
      signers: [FRIEND],
      pre: [],
      post: [{ accountIndex: 2, mint: USDC, uiTokenAmount: { amount: "5" } }, bal(3, USDC, OWNER, "1.5")],
    });
    expect(incomingTransfers(t, OWNER)).toEqual([]);
  });

  it("lists signers only", () => {
    expect(signersOf(tx({ signers: [FRIEND, OTHER], pre: [], post: [] }))).toEqual([FRIEND, OTHER]);
  });
});

describe("deposit state", () => {
  const now = Date.parse("2026-12-05T10:00:00Z");
  const at = (msAgo: number) => new Date(now - msAgo);

  it("is ready only when the check is clear AND the source is known", () => {
    expect(depositState({ screening: "clear", sourceKind: "linked", createdAt: at(0) }, now)).toEqual({ state: "ready", needsSource: false });
    expect(depositState({ screening: "clear", sourceKind: null, createdAt: at(0) }, now)).toEqual({ state: "checking", needsSource: true });
    expect(depositState({ screening: "checking", sourceKind: "splash_user", createdAt: at(0) }, now)).toEqual({ state: "checking", needsSource: false });
  });

  it("never becomes ready on a screening error, however long it waits", () => {
    const s = depositState({ screening: "error", sourceKind: "exchange:hata", createdAt: at(60 * 60_000) }, now);
    expect(s.state).toBe("still-checking");
    expect(isUsable({ screening: "error", sourceKind: "exchange:hata", createdAt: at(60 * 60_000) })).toBe(false);
  });

  it("says 'still checking' after about five minutes", () => {
    expect(depositState({ screening: "checking", sourceKind: "linked", createdAt: at(CHECK_WINDOW_MS - 1) }, now).state).toBe("checking");
    expect(depositState({ screening: "checking", sourceKind: "linked", createdAt: at(CHECK_WINDOW_MS + 1) }, now).state).toBe("still-checking");
  });

  it("rejects a flagged deposit whatever its source, and doesn't ask for one", () => {
    expect(depositState({ screening: "flagged", sourceKind: "linked", createdAt: at(0) }, now)).toEqual({ state: "rejected", needsSource: false });
    expect(depositState({ screening: "flagged", sourceKind: null, createdAt: at(0) }, now)).toEqual({ state: "rejected", needsSource: false });
  });

  it("treats an unknown source kind as not known", () => {
    expect(depositState({ screening: "clear", sourceKind: "somewhere", createdAt: at(0) }, now).needsSource).toBe(true);
  });
});

describe("when to screen again", () => {
  const now = Date.parse("2026-12-05T10:00:00Z");
  const d = (screening: "checking" | "error" | "clear" | "flagged", screenedAgo: number | null, createdAgo: number) => ({
    screening,
    screenedAt: screenedAgo === null ? null : new Date(now - screenedAgo),
    createdAt: new Date(now - createdAgo),
  });

  it("screens a new deposit straight away", () => expect(shouldScreen(d("checking", null, 0), now)).toBe(true));
  it("retries every 20 s in the first five minutes", () => {
    expect(shouldScreen(d("error", 19_000, 60_000), now)).toBe(false);
    expect(shouldScreen(d("error", 20_000, 60_000), now)).toBe(true);
  });
  it("backs off to every 5 minutes after that", () => {
    expect(shouldScreen(d("error", 60_000, 10 * 60_000), now)).toBe(false);
    expect(shouldScreen(d("error", CHECK_WINDOW_MS, 10 * 60_000), now)).toBe(true);
  });
  it("treats clear and flagged as final", () => {
    expect(shouldScreen(d("clear", null, 0), now)).toBe(false);
    expect(shouldScreen(d("flagged", null, 0), now)).toBe(false);
  });
});

describe("spending around held deposits", () => {
  const none = { total: 0n, rejected: 0n };

  it("allows anything up to the balance when nothing is held", () => {
    expect(checkSpendable(10n, none, 10n)).toEqual({ ok: true });
  });

  it("allows spending the part that isn't held", () => {
    expect(checkSpendable(10n, { total: 4n, rejected: 0n }, 6n)).toEqual({ ok: true });
  });

  it("refuses to dip into money still being checked, and says it's already in the wallet", () => {
    const r = checkSpendable(10n, { total: 4n, rejected: 0n }, 7n);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toMatch(/still being checked.*already in your wallet/);
  });

  it("explains a flagged deposit plainly", () => {
    const r = checkSpendable(10n, { total: 4n, rejected: 4n }, 7n);
    expect(!r.ok && r.reason).toMatch(/couldn't accept.*still in your wallet/);
  });

  it("says 'not enough' when the amount is over the balance", () => {
    expect(checkSpendable(10n, { total: 4n, rejected: 0n }, 11n)).toEqual({ ok: false, reason: "Not enough money in your wallet." });
  });

  it("holds everything when the held amount exceeds the balance (moved out elsewhere)", () => {
    expect(checkSpendable(3n, { total: 5n, rejected: 0n }, 1n).ok).toBe(false);
  });
});
