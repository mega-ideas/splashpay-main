import { describe, expect, it } from "vitest";
import { parseRmParam, parseSendPrefill, parseTokenParam, sendHref, senToKeypad } from "@/lib/send-link";

describe("/send?to=&rm=&token= prefill", () => {
  it("reads all three", () => {
    expect(parseSendPrefill({ to: "@Aisyah", rm: "50.00", token: "usdc" })).toEqual({ to: "aisyah", amount: "50", token: "USDC" });
    expect(parseSendPrefill({ to: "ravi_k", rm: "12.5", token: "MYRC" })).toEqual({ to: "ravi_k", amount: "12.50", token: "MYRC" });
  });

  it("drops bad values instead of guessing", () => {
    expect(parseSendPrefill({ rm: "-5", token: "DOGE" })).toEqual({ to: "", amount: "", token: null });
    expect(parseSendPrefill({ rm: "1e3" }).amount).toBe("");
    expect(parseSendPrefill({ rm: "10.505" }).amount).toBe("");
    expect(parseSendPrefill({ rm: "0" }).amount).toBe("");
    // More than the keypad holds (6 whole digits).
    expect(parseSendPrefill({ rm: "1000000" }).amount).toBe("");
    // Repeated params (?rm=1&rm=2) are ignored.
    expect(parseSendPrefill({ rm: ["1", "2"], to: ["a", "b"] })).toEqual({ to: "", amount: "", token: null });
  });

  it("money stays integer sen", () => {
    expect(parseRmParam("0.05")).toBe(5n);
    expect(parseRmParam("1,250.10")).toBe(125010n);
    expect(senToKeypad(5n)).toBe("0.05");
    expect(senToKeypad(5000n)).toBe("50");
    expect(senToKeypad(1250n)).toBe("12.50");
    expect(parseTokenParam(" usdt ")).toBe("USDT");
  });

  it("builds links that read back the same", () => {
    expect(sendHref({})).toBe("/send");
    const href = sendHref({ to: "Aisyah", rmSen: 5000n, token: "USDC" });
    expect(href).toBe("/send?to=aisyah&rm=50.00&token=USDC");
    const q = new URL(href, "http://x").searchParams;
    expect(parseSendPrefill({ to: q.get("to"), rm: q.get("rm"), token: q.get("token") })).toEqual({ to: "aisyah", amount: "50", token: "USDC" });
    expect(sendHref({ token: "MYRC" })).toBe("/send?token=MYRC");
  });
});
