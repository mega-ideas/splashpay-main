import { describe, expect, it } from "vitest";
import { ANNOUNCE_MAX_AGE_MS, announcementLines, englishNumber, malayNumber, pickVoice, spokenRinggit, takeNewPaid } from "@/lib/announce";

describe("malayNumber", () => {
  it.each([
    [0, "kosong"],
    [1, "satu"],
    [9, "sembilan"],
    [10, "sepuluh"],
    [11, "sebelas"],
    [12, "dua belas"],
    [19, "sembilan belas"],
    [20, "dua puluh"],
    [21, "dua puluh satu"],
    [50, "lima puluh"],
    [99, "sembilan puluh sembilan"],
    [100, "seratus"],
    [101, "seratus satu"],
    [250, "dua ratus lima puluh"],
    [1000, "seribu"],
    [1500, "seribu lima ratus"],
    [2018, "dua ribu lapan belas"],
    [11_000, "sebelas ribu"],
    [120_345, "seratus dua puluh ribu tiga ratus empat puluh lima"],
    [1_000_000, "satu juta"],
    [3_000_200, "tiga juta dua ratus"],
  ])("%i → %s", (n, words) => expect(malayNumber(n)).toBe(words));

  it("refuses fractions and negatives", () => {
    expect(() => malayNumber(1.5)).toThrow(RangeError);
    expect(() => malayNumber(-1)).toThrow(RangeError);
  });
});

describe("englishNumber", () => {
  it.each([
    [0, "zero"],
    [12, "twelve"],
    [21, "twenty-one"],
    [100, "one hundred"],
    [112, "one hundred and twelve"],
    [1005, "one thousand and five"],
    [1234, "one thousand two hundred and thirty-four"],
    [2_000_000, "two million"],
  ])("%i → %s", (n, words) => expect(englishNumber(n)).toBe(words));
});

describe("spokenRinggit", () => {
  it("reads ringgit and sen as words, never 'RM'", () => {
    expect(spokenRinggit(1250, "ms")).toBe("dua belas ringgit lima puluh sen");
    expect(spokenRinggit(1250, "en")).toBe("twelve ringgit fifty sen");
  });

  it("drops a zero part", () => {
    expect(spokenRinggit(700, "ms")).toBe("tujuh ringgit");
    expect(spokenRinggit(5, "ms")).toBe("lima sen");
    expect(spokenRinggit(0, "en")).toBe("zero ringgit");
  });

  it("takes whole sen only", () => {
    expect(() => spokenRinggit(12.5, "ms")).toThrow(RangeError);
  });
});

describe("announcementLines", () => {
  it("one line per payment, up to three", () => {
    expect(announcementLines([1250], "ms")).toEqual(["Diterima, dua belas ringgit lima puluh sen."]);
    expect(announcementLines([700, 350], "en")).toEqual(["Received, seven ringgit.", "Received, three ringgit fifty sen."]);
    expect(announcementLines([], "ms")).toEqual([]);
  });

  it("a summary for a burst", () => {
    expect(announcementLines([100, 200, 300, 400], "ms")).toEqual(["Diterima empat bayaran, jumlah sepuluh ringgit."]);
    expect(announcementLines([100, 200, 300, 450], "en")).toEqual(["Received four payments, ten ringgit fifty sen in all."]);
  });
});

describe("takeNewPaid", () => {
  const now = Date.parse("2026-12-07T04:00:00Z");
  const at = (msAgo: number) => new Date(now - msAgo).toISOString();
  const o = (id: string, paidAt: string | null) => ({ id, paidAt });

  it("returns unseen recent payments, oldest first, and remembers them", () => {
    const seen = new Set(["a"]);
    const orders = [o("c", at(5_000)), o("b", at(60_000)), o("a", at(1_000))];
    expect(takeNewPaid(seen, orders, now).map((x) => x.id)).toEqual(["b", "c"]);
    expect(takeNewPaid(seen, orders, now)).toEqual([]);
  });

  it("stays quiet about old payments but still marks them seen", () => {
    const seen = new Set<string>();
    expect(takeNewPaid(seen, [o("old", at(ANNOUNCE_MAX_AGE_MS + 1)), o("unpaid", null)], now)).toEqual([]);
    expect(seen).toEqual(new Set(["old", "unpaid"]));
  });
});

describe("pickVoice", () => {
  const v = (lang: string, name = lang, localService = false) => ({ lang, name, localService });

  it("prefers a Malay voice, then Indonesian", () => {
    expect(pickVoice([v("en-US"), v("ms-MY")], "ms")).toEqual({ voice: v("ms-MY"), lang: "ms" });
    expect(pickVoice([v("en-US"), v("id_ID")], "ms")).toEqual({ voice: v("id_ID"), lang: "ms" });
  });

  it("falls back to English words when no voice can read Malay", () => {
    expect(pickVoice([v("en-US"), v("en-GB")], "ms")).toEqual({ voice: v("en-GB"), lang: "en" });
  });

  it("picks the closest English, and an on-device voice first", () => {
    expect(pickVoice([v("en-US"), v("en-SG"), v("en-MY")], "en").voice?.lang).toBe("en-MY");
    expect(pickVoice([v("en-GB", "cloud"), v("en-GB", "local", true)], "en").voice?.name).toBe("local");
  });

  it("lets the engine choose when the phone lists no voices", () => {
    expect(pickVoice([], "ms")).toEqual({ voice: null, lang: "ms" });
  });
});
