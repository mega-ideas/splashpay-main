import { describe, it, expect } from "vitest";
import { describeError } from "@/server/tx";
import { sentence } from "@/components/pay/approve-sheet";

// What the person is told when the test run before a payment does not pass.
//
// These matter more than most copy: the test run is the last thing between
// someone and their money moving, and a message that names no cause leaves
// them with a dead screen and nothing to do about it. Written while settling
// the first devnet café order, where a wallet with no SOL produced exactly
// that: zero logs, zero units, and "The test run failed".

const noLogs: string[] = [];

describe("a transaction that never started", () => {
  it("says it could not start, not that it failed", () => {
    // No logs means the runtime turned it away before the first instruction.
    // "Failed" reads as though the payment itself was refused, which is a
    // different thing and sends the person looking in the wrong place.
    expect(describeError({ err: "something unrecognised" }, noLogs)).toBe("The test run couldn't start");
  });

  it("still names a cause it recognises, even with no logs", () => {
    expect(describeError({ err: "AccountNotFound" }, noLogs)).toBe("Your wallet has no SOL or tokens yet");
  });
});

describe("a fee payer with no SOL", () => {
  // The commonest way a first payment fails, and it had no mapping at all.
  const credit = "Attempt to debit an account but found no record of a prior credit.";

  it("is named from the error", () => {
    expect(describeError({ err: credit }, noLogs)).toBe("Your wallet needs a little SOL for the network fee");
  });

  it("is named from the logs", () => {
    expect(describeError({ err: {} }, [credit])).toBe("Your wallet needs a little SOL for the network fee");
  });

  it("is not confused with having no money to pay with", () => {
    // Two different problems: no SOL for the fee, versus not enough of the
    // token being spent. Telling someone to add USDC when they need SOL
    // sends them to the wrong faucet.
    expect(describeError({ err: {} }, ["insufficient funds"])).toBe("Not enough money in your wallet");
  });
});

describe("the causes that were already named stay named", () => {
  it("prefers the program's own error message", () => {
    expect(describeError({ err: {} }, ["Program log: Error Message: Order already settled."])).toBe("Order already settled");
  });

  it("names rent separately from the fee", () => {
    expect(describeError({ err: "InsufficientFundsForRent" }, noLogs)).toBe("Your wallet needs a little SOL for the account rent");
  });

  it("falls back to the program's error code", () => {
    expect(describeError({ err: { InstructionError: [0, { Custom: 6002 }] } }, ["Program X invoke [1]"])).toBe("Program error 6002");
  });
});

describe("the failure line reads as two sentences", () => {
  // It rendered as "The test run failed No money moved." - the messages above
  // carry no terminal stop, because they are also read mid-sentence.
  it("adds the stop a message does not have", () => {
    expect(sentence("The test run couldn't start")).toBe("The test run couldn't start.");
    expect(sentence("Your wallet needs a little SOL for the network fee")).toBe("Your wallet needs a little SOL for the network fee.");
  });

  it("does not double a stop a message already has", () => {
    expect(sentence("The test run failed.")).toBe("The test run failed.");
    expect(sentence("Is that your wallet?")).toBe("Is that your wallet?");
  });

  it("every message describeError can return ends in exactly one stop", () => {
    const messages = [
      describeError({ err: "something unrecognised" }, noLogs),
      describeError({ err: "AccountNotFound" }, noLogs),
      describeError({ err: "InsufficientFundsForRent" }, noLogs),
      describeError({ err: "Attempt to debit an account but found no record of a prior credit." }, noLogs),
      describeError({ err: {} }, ["insufficient lamports"]),
      describeError({ err: {} }, ["Program log: Error Message: Mint is not allowed."]),
    ];
    for (const m of messages) {
      expect(m.endsWith(".")).toBe(false);
      expect(sentence(m).match(/\.+$/)![0]).toBe(".");
    }
  });
});
