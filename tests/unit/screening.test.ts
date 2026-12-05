import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { extractSolAddresses } from "@/lib/screening";
import { __resetScreening, screenAddresses } from "@/server/screening";

// Made-up rows in the shape of the OFAC SDN export (not real entries).
const LISTED = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU";
const CLEAN = "H6s2A9QosWHnPxe2kPZV3Luop6YVqx3TNdYqzgR1n64U";
const ROW = (n: number, remarks: string) => `${n},"EXAMPLE PERSON ${n}","individual","CYBER2","","","","","","","","${remarks}"`;
const SDN = [
  ROW(1, `Digital Currency Address - ETH 0x1111111111111111111111111111111111111111; Digital Currency Address - SOL ${LISTED};`),
  ROW(2, "Digital Currency Address - XBT bc1qexampleexampleexampleexample00"),
  ...Array.from({ length: 2_000 }, (_, i) => ROW(i + 3, "a.k.a. EXAMPLE; nothing to see here")),
].join("\n");
const COMMENTS = `9,"Digital Currency Address - SOL ${CLEAN.slice(0, -1)}Z"`;

describe("OFAC address extraction", () => {
  it("pulls Solana addresses out of the remarks and nothing else", () => {
    expect([...extractSolAddresses(SDN)]).toEqual([LISTED]);
  });
  it("dedupes and ignores other chains", () => {
    expect(extractSolAddresses(`Digital Currency Address - SOL ${LISTED}; Digital Currency Address - SOL ${LISTED}`).size).toBe(1);
    expect(extractSolAddresses("Digital Currency Address - ETH 0xabc").size).toBe(0);
  });
});

describe("screening", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    __resetScreening();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const serve = () =>
    fetchMock.mockImplementation(async (url: string) => new Response(url.endsWith("SDN_COMMENTS.CSV") ? COMMENTS : SDN, { status: 200 }));

  it("clears an address that isn't listed and flags one that is", async () => {
    serve();
    expect(await screenAddresses([CLEAN])).toBe("clear");
    expect(await screenAddresses([CLEAN, LISTED])).toBe("flagged");
    // Both files once, then cached.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns error, never clear, when the list can't be loaded", async () => {
    fetchMock.mockResolvedValue(new Response("busy", { status: 503 }));
    expect(await screenAddresses([CLEAN])).toBe("error");
  });

  it("treats a truncated list as no list", async () => {
    fetchMock.mockImplementation(async () => new Response("tiny", { status: 200 }));
    expect(await screenAddresses([CLEAN])).toBe("error");
  });

  it("keeps using the last good list for a while when a refresh fails", async () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-05T00:00:00Z") });
    serve();
    expect(await screenAddresses([LISTED])).toBe("flagged");
    fetchMock.mockRejectedValue(new Error("offline"));
    vi.setSystemTime(Date.parse("2026-12-06T01:00:00Z"));
    expect(await screenAddresses([LISTED])).toBe("flagged");
    vi.setSystemTime(Date.parse("2026-12-13T01:00:00Z"));
    expect(await screenAddresses([CLEAN])).toBe("error");
  });

  it("ignores empty sources", async () => {
    serve();
    expect(await screenAddresses([null, undefined])).toBe("clear");
  });
});
