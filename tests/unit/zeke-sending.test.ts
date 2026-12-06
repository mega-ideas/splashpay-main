import { describe, expect, it } from "vitest";
import {
  DRAFT_TTL_MS,
  SENDING_STALE_MS,
  canReview,
  checkMarkSending,
  draftPhase,
  openDrafts,
  sendingIsStale,
  type ZekeDraft,
} from "@/lib/zeke/draft";
import { BAR_COUNT, QUIET, levelsFrom } from "@/lib/zeke/wave";

// The double-pay fix: once the person signs, the draft holds the signature
// and is "sending". It is never offered for approval again, even after a
// reload or past its expiry, and a second signature is refused.

const NOW = Date.parse("2026-12-05T12:00:00Z");
const SIG_A = "5".repeat(88);
const SIG_B = "4".repeat(88);
const draft = (over: Partial<ZekeDraft> = {}): ZekeDraft => ({
  id: "zd_00000000000000000001",
  kind: "send",
  to: { handle: "aisyah", address: "H6s2A9QosWHnPxe2kPZV3Luop6YVqx3TNdYqzgR1n64U" },
  amountSen: "5000",
  note: null,
  source: "typed",
  saved: true,
  expiresAt: new Date(NOW + DRAFT_TTL_MS).toISOString(),
  status: "draft",
  createdAt: new Date(NOW).toISOString(),
  ...over,
});
const sending = (at = NOW) => ({ symbol: "MYRC" as const, amountBase: "50000000", at: new Date(at).toISOString() });

describe("draftPhase", () => {
  it("open until signed, then sending", () => {
    expect(draftPhase(draft(), NOW)).toBe("open");
    expect(draftPhase(draft({ txSig: SIG_A, sending: sending() }), NOW)).toBe("sending");
  });

  it("a signed draft stays sending past its expiry: the money may be moving", () => {
    expect(draftPhase(draft(), NOW + DRAFT_TTL_MS)).toBe("expired");
    expect(draftPhase(draft({ txSig: SIG_A }), NOW + DRAFT_TTL_MS + 60_000)).toBe("sending");
  });

  it("closed statuses win", () => {
    expect(draftPhase(draft({ status: "approved", txSig: SIG_A }), NOW)).toBe("paid");
    expect(draftPhase(draft({ status: "rejected" }), NOW)).toBe("cancelled");
    expect(draftPhase(draft({ status: "rejected", txSig: SIG_A }), NOW)).toBe("cancelled");
    expect(draftPhase(draft({ status: "expired" }), NOW)).toBe("expired");
  });
});

describe("canReview", () => {
  it("only an open draft can be reviewed and signed", () => {
    expect(canReview(draft(), NOW)).toBe(true);
    expect(canReview(draft({ txSig: SIG_A }), NOW)).toBe(false);
    expect(canReview(draft(), NOW + DRAFT_TTL_MS)).toBe(false);
    expect(canReview(draft({ status: "approved" }), NOW)).toBe(false);
    expect(canReview(draft({ status: "rejected" }), NOW)).toBe(false);
  });
});

describe("openDrafts", () => {
  it("leaves out sending drafts, so a reload never offers them for approval", () => {
    const list = [draft({ id: "zd_a" }), draft({ id: "zd_b", txSig: SIG_A, sending: sending() })];
    expect(openDrafts(list, NOW).map((d) => d.id)).toEqual(["zd_a"]);
  });
});

describe("checkMarkSending", () => {
  it("accepts the first signature on an open draft", () => {
    expect(checkMarkSending({ status: "draft", txSig: null }, SIG_A)).toEqual({ ok: true, already: false });
  });

  it("is idempotent for the same signature", () => {
    expect(checkMarkSending({ status: "draft", txSig: SIG_A }, SIG_A)).toEqual({ ok: true, already: true });
    expect(checkMarkSending({ status: "approved", txSig: SIG_A }, SIG_A)).toEqual({ ok: true, already: true });
  });

  it("refuses a second, different signature: that would be paying twice", () => {
    expect(checkMarkSending({ status: "draft", txSig: SIG_A }, SIG_B)).toMatchObject({ ok: false, code: "other_signature" });
  });

  it("refuses a closed draft", () => {
    expect(checkMarkSending({ status: "rejected", txSig: null }, SIG_A)).toMatchObject({ ok: false, code: "closed" });
    expect(checkMarkSending({ status: "expired", txSig: null }, SIG_A)).toMatchObject({ ok: false, code: "closed" });
  });
});

describe("sendingIsStale", () => {
  it("after five minutes with no confirmation", () => {
    expect(sendingIsStale(draft({ sending: sending(NOW) }), NOW + SENDING_STALE_MS - 1)).toBe(false);
    expect(sendingIsStale(draft({ sending: sending(NOW) }), NOW + SENDING_STALE_MS)).toBe(true);
    expect(sendingIsStale(draft({ sending: null }), NOW + SENDING_STALE_MS * 2)).toBe(false);
  });
});

describe("levelsFrom (voice waveform)", () => {
  it("silence gives quiet bars, loud gives full bars, always BAR_COUNT long", () => {
    const quiet = levelsFrom(new Uint8Array(128));
    expect(quiet).toHaveLength(BAR_COUNT);
    expect(quiet.every((l) => l === QUIET)).toBe(true);
    const loud = levelsFrom(new Uint8Array(128).fill(255));
    expect(loud.every((l) => l === 1)).toBe(true);
  });

  it("follows the level of each band", () => {
    const data = new Uint8Array(128);
    data.fill(100, 1, 4); // the first band only
    const l = levelsFrom(data);
    expect(l[0]).toBeCloseTo(0.5, 1);
    expect(l[BAR_COUNT - 1]).toBe(QUIET);
  });
});
