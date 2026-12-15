import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The exchange seam (16 Dec 2026).
 *
 * The behaviour worth pinning here is the refusal. Splashz ships with no
 * exchange credentials, and the one thing that must never happen is a screen
 * showing a price, a fee or a fill that came from nowhere. So every test below
 * is a different way of being half-configured, and every one of them has to
 * come back `connected: false`.
 */

const KEYS = ["EXCHANGE_API_BASE", "EXCHANGE_API_KEY", "EXCHANGE_API_SECRET", "EXCHANGE_VENUE"] as const;
const saved: Record<string, string | undefined> = {};

async function load(env: Partial<Record<(typeof KEYS)[number], string>>) {
  for (const k of KEYS) delete process.env[k];
  for (const [k, v] of Object.entries(env)) process.env[k] = v;
  vi.resetModules();
  return import("@/server/exchange");
}

beforeEach(() => {
  for (const k of KEYS) saved[k] = process.env[k];
});

afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.restoreAllMocks();
});

const FULL = {
  EXCHANGE_API_BASE: "https://api.example.test/",
  EXCHANGE_API_KEY: "k",
  EXCHANGE_API_SECRET: "s",
};

describe("whether an exchange is connected at all", () => {
  it("is not connected when nothing is set, which is how Splashz ships", async () => {
    const m = await load({});
    expect(m.exchangeConfig()).toBeNull();
    expect(m.exchangeConnected()).toBe(false);
  });

  it.each([
    ["no base URL", { EXCHANGE_API_KEY: "k", EXCHANGE_API_SECRET: "s" }],
    ["no key", { EXCHANGE_API_BASE: "https://api.example.test", EXCHANGE_API_SECRET: "s" }],
    ["no secret", { EXCHANGE_API_BASE: "https://api.example.test", EXCHANGE_API_KEY: "k" }],
  ])("stays off with %s, rather than calling with half a configuration", async (_name, env) => {
    const m = await load(env);
    expect(m.exchangeConfig()).toBeNull();
  });

  it("refuses plain http, so credentials never travel in the clear", async () => {
    const m = await load({ ...FULL, EXCHANGE_API_BASE: "http://api.example.test" });
    expect(m.exchangeConfig()).toBeNull();
  });

  it("is connected once all three are set, and trims the trailing slash", async () => {
    const m = await load(FULL);
    expect(m.exchangeConfig()).toMatchObject({ base: "https://api.example.test", key: "k", secret: "s" });
    expect(m.exchangeConnected()).toBe(true);
  });

  it("names the venue when told, and stays vague rather than guessing when not", async () => {
    expect((await load(FULL)).exchangeConfig()?.venue).toBe("our exchange partner");
    expect((await load({ ...FULL, EXCHANGE_VENUE: "Example Exchange" })).exchangeConfig()?.venue).toBe("Example Exchange");
  });
});

describe("asking for a price", () => {
  const ask = { symbol: "BTC", side: "buy" as const, amountMinor: 10_000n, currency: "MYR" };

  it("says plainly that it is not switched on, and calls nobody", async () => {
    const m = await load({});
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const r = await m.getExchangeQuote(ask);
    expect(r.connected).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
    // The sentence points at the thing that does work today.
    if (!r.connected) expect(r.reason).toMatch(/regulated exchange/);
  });

  it("passes the order through when configured, and never guesses the host", async () => {
    const m = await load(FULL);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ units: "0.0012", amountMinor: "10000", feeMinor: "25" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const r = await m.getExchangeQuote(ask);
    expect(r.connected).toBe(true);
    if (r.connected) {
      expect(r.units).toBe("0.0012");
      expect(r.feeMinor).toBe("25");
      expect(r.currency).toBe("MYR");
    }
    const url = new URL((fetchSpy.mock.calls[0]![0] as URL).toString());
    // The host is the configured one, never a constant compiled in here.
    expect(url.host).toBe("api.example.test");
    expect(url.searchParams.get("symbol")).toBe("BTC");
    expect(url.searchParams.get("amount")).toBe("10000");
  });

  it("reports a refusal instead of inventing a fill", async () => {
    const m = await load(FULL);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("nope", { status: 503 }));
    const r = await m.getExchangeQuote(ask);
    expect(r.connected).toBe(false);
    if (!r.connected) expect(r.reason).toMatch(/Nothing was bought or sold/);
  });

  it("reports a price it cannot read instead of showing a blank one", async () => {
    const m = await load(FULL);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ somethingElse: true }), { status: 200, headers: { "content-type": "application/json" } }),
    );
    const r = await m.getExchangeQuote(ask);
    expect(r.connected).toBe(false);
  });

  it("survives the exchange being unreachable", async () => {
    const m = await load(FULL);
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("ECONNREFUSED"));
    const r = await m.getExchangeQuote(ask);
    expect(r.connected).toBe(false);
    if (!r.connected) expect(r.reason).toMatch(/Couldn't reach/);
  });
});
