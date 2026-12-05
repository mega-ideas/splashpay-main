import { describe, expect, it } from "vitest";
import { addressesLookAlike, assessRecipient, handlesLookAlike } from "@/server/contacts";

const ME = "CJgNr76mw4yX4ED6LabDQjKdn64x7d4ySzVDLUgdCX7T";
const AISYAH = { handle: "aisyah", address: "H6s2A9QosWHnPxe2kPZV3Luop6YVqx3TNdYqzgR1n64U" };
const RAVI = { handle: "ravi_k", address: "6F9wpXF32Xft8jEKLHawJj2XYNrQ5kkXNMB7d5jvNdY5" };
// Same first 4 and last 4 as Aisyah's wallet: the address-poisoning shape.
const POISON = "H6s2zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzn64U";
const STRANGER = { handle: "meiling", address: "GJfHjE4qit2XcXzza8AUsmPS6n7bhW6H2MSsBW8T2cEj" };

describe("lookalikes", () => {
  it("addresses that share both ends", () => {
    expect(addressesLookAlike(AISYAH.address, POISON)).toBe(true);
    expect(addressesLookAlike(AISYAH.address, AISYAH.address)).toBe(false);
    expect(addressesLookAlike(AISYAH.address, RAVI.address)).toBe(false);
  });

  it("handles one swap or a confusable away", () => {
    expect(handlesLookAlike("aisyah", "aisyah_")).toBe(true);
    expect(handlesLookAlike("aisyah", "a1syah")).toBe(true);
    expect(handlesLookAlike("aisyah", "aisyab")).toBe(true);
    expect(handlesLookAlike("ravi_k", "ravik")).toBe(true);
    expect(handlesLookAlike("aisyah", "aisyah")).toBe(false);
    expect(handlesLookAlike("aisyah", "meiling")).toBe(false);
    // Short handles need more than one letter's difference to warn.
    expect(handlesLookAlike("ali", "alia")).toBe(false);
  });
});

describe("assessRecipient (address-poisoning guard)", () => {
  const known = [AISYAH, RAVI];

  it("someone known: no warning", () => {
    expect(assessRecipient(AISYAH, known, ME)).toEqual({ isMe: false, firstTime: false, lookalike: null, handleMoved: null });
  });

  it("a first-time recipient is flagged", () => {
    expect(assessRecipient(STRANGER, known, ME)).toEqual({ isMe: false, firstTime: true, lookalike: null, handleMoved: null });
  });

  it("nobody known yet: everyone is first-time", () => {
    expect(assessRecipient(AISYAH, [], ME).firstTime).toBe(true);
  });

  it("a lookalike address of a known contact is flagged", () => {
    const r = assessRecipient({ handle: "aisyah_m", address: POISON }, known, ME);
    expect(r.firstTime).toBe(true);
    expect(r.lookalike).toEqual(AISYAH);
  });

  it("a lookalike handle of a known contact is flagged", () => {
    const r = assessRecipient({ handle: "a1syah", address: STRANGER.address }, known, ME);
    expect(r.lookalike).toEqual(AISYAH);
  });

  it("a saved handle that now points to another wallet is flagged", () => {
    const r = assessRecipient({ handle: "aisyah", address: STRANGER.address }, known, ME);
    expect(r.handleMoved).toEqual(AISYAH);
    expect(r.firstTime).toBe(true);
  });

  it("yourself", () => {
    expect(assessRecipient({ handle: "sky", address: ME }, known, ME)).toMatchObject({ isMe: true, firstTime: false });
  });
});
