import { describe, expect, it } from "vitest";
import { CATEGORIES_MAX, decodeEntities, firstSafeUrl, htmlToText, linkHost, profileFrom, safeHttpUrl, statsFrom } from "@/lib/coin-profile";

// A coin's profile from CoinGecko's /coins/{id}: the HTML description must
// come out as plain text, links must be http(s), stats must be in the unit
// asked for. Nothing here is ever rendered as HTML.

describe("htmlToText", () => {
  it("keeps link text and drops the links", () => {
    expect(htmlToText('Bitcoin is <a href="https://www.coingecko.com/en/coins/bitcoin">the first</a> cryptocurrency.')).toBe(
      "Bitcoin is the first cryptocurrency.",
    );
  });

  it("removes scripts, styles and comments with their contents, and every tag", () => {
    const html = 'Hi<script>alert("x")</script><style>p{}</style><!-- <a href="javascript:1">x</a> --><img src=x onerror=alert(1)> there<b>!</b>';
    expect(htmlToText(html)).toBe("Hi there!");
  });

  it("decodes entities once, so escaped markup stays text", () => {
    expect(htmlToText("Fish &amp; chips &lt;b&gt; &#8217;s &#x2014; &nbsp;ok")).toBe("Fish & chips <b> ’s — ok");
    expect(htmlToText("&amp;lt;script&amp;gt;")).toBe("&lt;script&gt;");
    expect(decodeEntities("&#0; &#x1F600; &#xD800; &unknown;")).toBe(" 😀  &unknown;");
  });

  it("keeps paragraphs and tidies whitespace", () => {
    expect(htmlToText("One.\r\n\r\n\r\n  Two   words.<br>Three.<p>Four.</p>Five.")).toBe("One.\n\nTwo words.\nThree.Four.\n\nFive.");
  });

  it("drops an unclosed tag at the end rather than leaking it", () => {
    expect(htmlToText('Safe text <a href="https://x.example')).toBe("Safe text");
  });

  it("gives null for nothing, and cuts long text at a word", () => {
    expect(htmlToText("")).toBeNull();
    expect(htmlToText("   <p> </p> ")).toBeNull();
    expect(htmlToText(null)).toBeNull();
    expect(htmlToText(42)).toBeNull();
    expect(htmlToText("alpha beta gamma delta", 13)).toBe("alpha beta…");
  });
});

describe("links", () => {
  it("accepts only absolute http(s) URLs without credentials", () => {
    expect(safeHttpUrl("https://bitcoin.org/bitcoin.pdf")).toBe("https://bitcoin.org/bitcoin.pdf");
    expect(safeHttpUrl("http://www.bitcoin.org")).toBe("http://www.bitcoin.org/");
    expect(safeHttpUrl(" https://solana.com ")).toBe("https://solana.com/");
    for (const bad of [
      "javascript:alert(1)",
      "JAVASCRIPT:alert(1)",
      "data:text/html,<script>",
      "ftp://x.org/a",
      "//evil.example",
      "/relative",
      "https://user:pw@evil.example",
      "https://localhost/",
      'https://x.org/"onmouseover="1',
      "https://x.org/a b",
      "",
      null,
      ["https://x.org"],
    ])
      expect(safeHttpUrl(bad)).toBeNull();
  });

  it("takes the first safe link from CoinGecko's lists", () => {
    expect(firstSafeUrl(["", "javascript:x", "https://mempool.space/", "https://blockchair.com/"])).toBe("https://mempool.space/");
    expect(firstSafeUrl("https://bitcoin.org/bitcoin.pdf")).toBe("https://bitcoin.org/bitcoin.pdf");
    expect(firstSafeUrl(["", null])).toBeNull();
    expect(firstSafeUrl(undefined)).toBeNull();
  });

  it("labels a link by its host", () => {
    expect(linkHost("https://www.bitcoin.org/en/")).toBe("bitcoin.org");
    expect(linkHost("https://explorer.solana.com/")).toBe("explorer.solana.com");
  });
});

describe("stats", () => {
  const md = {
    high_24h: { myr: 216013, usd: 51600, idr: 948341684 },
    low_24h: { myr: 171850 },
    ath: { myr: 531427, idr: 2091468459 },
    ath_date: { myr: "2025-10-06T10:57:42.000Z" },
    ath_change_percentage: { myr: -66.1 },
    atl: { myr: 211.18 },
    atl_date: { myr: "2013-07-05T00:00:00.000Z" },
    atl_change_percentage: { myr: 85111.3 },
    circulating_supply: 20119925,
    total_supply: 20119925,
    max_supply: 21000000,
    max_supply_infinite: false,
  };

  it("reads every figure in the unit asked for", () => {
    expect(statsFrom(md, "myr")).toEqual({
      high24h: 216013,
      low24h: 171850,
      circulating: 20119925,
      total: 20119925,
      max: 21000000,
      maxInfinite: false,
      ath: 531427,
      athDate: "2025-10-06T10:57:42.000Z",
      athChangePct: -66.1,
      atl: 211.18,
      atlDate: "2013-07-05T00:00:00.000Z",
      atlChangePct: 85111.3,
    });
    // Missing in that unit means missing, not another unit's number.
    expect(statsFrom(md, "idr")).toMatchObject({ high24h: 948341684, low24h: null, ath: 2091468459, athDate: null, atl: null });
  });

  it("says ∞ only when CoinGecko says there's no cap and gives none", () => {
    expect(statsFrom({ max_supply: null, max_supply_infinite: true }, "usd")).toMatchObject({ max: null, maxInfinite: true });
    expect(statsFrom({ max_supply: 21e6, max_supply_infinite: true }, "usd")).toMatchObject({ max: 21e6, maxInfinite: false });
    expect(statsFrom({ max_supply: null, max_supply_infinite: null }, "usd").maxInfinite).toBe(false);
  });

  it("drops negative or non-numeric figures and bad dates", () => {
    const s = statsFrom({ circulating_supply: -1, high_24h: { usd: Number.NaN }, ath_date: { usd: "not a date" } }, "usd");
    expect(s).toMatchObject({ circulating: null, high24h: null, athDate: null });
    expect(statsFrom(null, "usd").ath).toBeNull();
  });
});

describe("profileFrom", () => {
  it("builds the profile Market shows", () => {
    const p = profileFrom(
      {
        id: "bitcoin",
        description: { en: '<a href="https://x.example">Bitcoin</a> is digital money.', zh: "比特币" },
        categories: ["Smart Contract Platform", "Layer 1 (L1)", "Layer 1 (L1)", "<b>FTX</b> Holdings", "", 7, "Proof of Work (PoW)", "Extra"],
        genesis_date: "2009-01-03",
        hashing_algorithm: "SHA-256",
        links: { homepage: ["http://www.bitcoin.org", "", ""], whitepaper: "https://bitcoin.org/bitcoin.pdf", blockchain_site: ["", "https://mempool.space/"] },
        market_data: { ath: { usd: 126080 } },
      },
      "usd",
    );
    expect(p.description).toBe("Bitcoin is digital money.");
    expect(p.categories).toEqual(["Smart Contract Platform", "Layer 1 (L1)", "FTX Holdings", "Proof of Work (PoW)"]);
    expect(p.categories.length).toBeLessThanOrEqual(CATEGORIES_MAX);
    expect(p.genesisDate).toBe("2009-01-03");
    expect(p.hashingAlgorithm).toBe("SHA-256");
    expect(p.links).toEqual({ homepage: "http://www.bitcoin.org/", whitepaper: "https://bitcoin.org/bitcoin.pdf", explorer: "https://mempool.space/" });
    expect(p.stats.ath).toBe(126080);
  });

  it("copes with a coin that has almost nothing", () => {
    const p = profileFrom({ id: "x", genesis_date: "Jan 2009", hashing_algorithm: "   ", description: { en: "" } }, "myr");
    expect(p).toMatchObject({
      description: null,
      categories: [],
      genesisDate: null,
      hashingAlgorithm: null,
      links: { homepage: null, whitepaper: null, explorer: null },
    });
    expect(profileFrom(null, "myr").description).toBeNull();
  });
});
