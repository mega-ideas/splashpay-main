import { describe, expect, it } from "vitest";
import { draftedBy, isTransferId, partyLine, receiptPath, seesItLine, shareText, transferIdFor } from "@/lib/transfers/receipt";

const SIG = "5".repeat(88);

describe("sent receipt helpers", () => {
  it("transfer ids are tx_<signature>", () => {
    expect(transferIdFor(SIG)).toBe(`tx_${SIG}`);
    expect(isTransferId(`tx_${SIG}`)).toBe(true);
    expect(isTransferId("t1")).toBe(false);
    expect(isTransferId(`tx_${SIG}/../x`)).toBe(false);
    expect(isTransferId("tx_0OIl")).toBe(false);
    expect(receiptPath(`tx_${SIG}`)).toBe(`/receipt/send/tx_${SIG}`);
  });

  it("'Drafted by Zeke' only for the sender, only for Zeke", () => {
    expect(draftedBy("zeke", "sender")).toBe("Zeke · approved by you");
    expect(draftedBy("zeke", "receiver")).toBeNull();
    expect(draftedBy("zeke", null)).toBeNull();
    expect(draftedBy("send", "sender")).toBeNull();
  });

  it("party lines and the sees-it line", () => {
    const addr = "H6s2A9QosWHnPxe2kPZV3Luop6YVqx3TNdYqzgR1n64U";
    expect(partyLine("aisyah", addr)).toBe("@aisyah · ··n64U");
    expect(partyLine(null, addr)).toBe("··n64U");
    expect(seesItLine("aisyah", "sender")).toBe("@aisyah sees it now. Saved to Recent activity.");
    expect(seesItLine(null, "sender")).toBe("Saved to Recent activity.");
    expect(seesItLine("aisyah", "receiver")).toBeNull();
  });

  it("share text never names anyone", () => {
    expect(shareText({ rm: "RM 50.00", token: "11.93 USDC", sent: true })).toBe("Sent RM 50.00 (11.93 USDC) with Splash Pay, on Solana.");
    expect(shareText({ rm: null, token: "5.00 USDC", sent: false })).toBe("Received 5.00 USDC with Splash Pay, on Solana.");
  });
});
