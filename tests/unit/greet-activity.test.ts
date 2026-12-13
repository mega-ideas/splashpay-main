import { describe, expect, it } from "vitest";
import { greetName, initialsOf } from "@/lib/greet";
import { depositTitle } from "@/lib/activity";

const ADDR = "7GkFzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzpQ2x";

describe("Home greeting", () => {
  it("display name, then @handle, then the short wallet", () => {
    expect(greetName({ displayName: " Sky ", handle: "sky_f" }, ADDR)).toBe("Sky");
    expect(greetName({ displayName: "", handle: "sky_f" }, ADDR)).toBe("@sky_f");
    // No name and no handle means no name on Home: the wallet address is not
    // a greeting, and it now lives only in Me.
    expect(greetName({ handle: null }, ADDR)).toBeNull();
    expect(greetName(null, ADDR)).toBeNull();
    // Read defensively: a wrong type is ignored.
    expect(greetName({ displayName: 42, handle: "sky" }, ADDR)).toBe("@sky");
  });

  it("initials", () => {
    expect(initialsOf({ displayName: "Sky Firdaus" }, ADDR)).toBe("SF");
    expect(initialsOf({ handle: "sky" }, ADDR)).toBe("SK");
    expect(initialsOf({ handle: "mei_ling" }, ADDR)).toBe("ML");
    expect(initialsOf(null, ADDR)).toBe("7G");
  });
});

describe("deposit row titles", () => {
  it("names the linked wallet or the exchange", () => {
    expect(depositTitle({ from: "pQ2x", source: "linked", wallet: "phantom" })).toBe("From your Phantom");
    expect(depositTitle({ from: "pQ2x", source: "exchange:hata", wallet: null })).toBe("From Hata");
    expect(depositTitle({ from: "pQ2x", source: "exchange:blox" })).toBe("From BLOX");
    expect(depositTitle({ from: "9xQ2" })).toBe("From ··9xQ2");
    expect(depositTitle({ from: null })).toBe("Deposit");
  });
});
