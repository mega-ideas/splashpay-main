import { describe, expect, it } from "vitest";
import { MAX_TRIES, signInError } from "@/components/onboarding/sign-in-flow";

describe("sign-in error copy", () => {
  it("says what to do, not what Privy called it", () => {
    expect(signInError(new Error("Too many requests"), "x")).toBe("Too many tries. Wait a minute and start again.");
    expect(signInError(new Error("OTP has expired"), "x")).toBe("That code has expired. Send a new one.");
    expect(signInError(new Error("Invalid code"), "x")).toBe("That code didn't match. Check it and try again.");
    expect(signInError(new Error("Failed to fetch"), "x")).toBe("No connection. Check your network and try again.");
  });

  // "expired" also contains no "invalid", but Privy words some as both; the
  // expiry branch runs first so the advice is to resend, not to retype.
  it("prefers resend over retype when a code is both invalid and expired", () => {
    expect(signInError(new Error("invalid or expired code"), "x")).toBe("That code has expired. Send a new one.");
  });

  it("falls back to the caller's wording when nothing matches", () => {
    expect(signInError(new Error("kaboom"), "We couldn't send the code.")).toBe("We couldn't send the code.");
    expect(signInError("not an error", "fallback")).toBe("fallback");
  });

  // Privy invalidates a code after five wrong tries; the screen counts down
  // to the same number so it never asks for a sixth.
  it("counts down to Privy's own limit", () => {
    expect(MAX_TRIES).toBe(5);
  });
});
