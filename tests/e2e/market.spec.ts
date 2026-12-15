import { test, expect, fakeApi, json, NOW } from "./fixtures/api";
import { sheet } from "./fixtures/ui";

// Market reads CoinGecko through /api/market. Every answer here is a fixture;
// coin images point at CoinGecko's host, which the fixtures block, so the
// ticker badges show instead.

const IMG = (n: string) => `https://coin-images.coingecko.com/coins/images/1/large/${n}.png`;
const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOL_MINT = "So11111111111111111111111111111111111111112";
const NVDA_MINT = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
const jup = (mint: string) => ({ mint, url: `https://jup.ag/swap?sell=${USDC_MINT}&buy=${mint}` });

function row(id: string, symbol: string, name: string, price: number, change: number, rank: number | null, extra: Record<string, unknown> = {}) {
  return { id, symbol, name, image: IMG(id), price, change24h: change, rank, spark: [1, 1.2, 1.1, 1.4, 1.3], peg: null, ...extra };
}

const PRICE: Record<string, Record<string, number>> = {
  bitcoin: { myr: 216978.1, usd: 51784.66, idr: 804053092 },
  solana: { myr: 275.41, usd: 65.73, idr: 1026361 },
};

const ROWS: Record<string, (vs: string) => unknown[]> = {
  top: (vs) => [row("bitcoin", "BTC", "Bitcoin", PRICE.bitcoin![vs]!, -1.1, 1), row("solana", "SOL", "Solana", PRICE.solana![vs]!, -0.4, 7)],
  solana: () => [row("solana", "SOL", "Solana", 275.41, -0.4, 7), row("jupiter-exchange-solana", "JUP", "Jupiter", 0.9578, 5.4, 80)],
  stocks: () => [row("nvidia-xstock", "NVDAX", "NVIDIA xStock", 586.77, -1.4, 196)],
  stable: () => [
    row("blox-myrc", "MYRC", "MYRC", 0.998, 0, 900, { peg: { status: "on", against: "MYR", price: 0.998 } }),
    row("tether", "USDT", "Tether", 4.18, 0, 3, { peg: { status: "on", against: "USD", price: 0.9987 } }),
    row("usd-coin", "USDC", "USDC", 4.06, -2.9, 6, { peg: { status: "off", against: "USD", price: 0.97 } }),
  ],
};

function list(segment: string, vs: string, stale = false, asOf = NOW()) {
  return { segment, vs, rows: ROWS[segment]!(vs), asOf, stale, source: "CoinGecko" };
}

/** CoinGecko's description arrives as plain text from the server (tags stripped there). */
const ABOUT =
  "Solana is a blockchain built for fast, low-cost transactions. It uses proof of history together with proof of stake so validators agree on the order of events without waiting on each other.\n\nSOL pays network fees and is staked to secure the network. Thousands of apps run on it, from payments to games, and its tokens move in under a second.";

function profile(vs: string) {
  const k = vs === "usd" ? 1 / 4.19 : vs === "idr" ? 3727 : 1;
  return {
    description: ABOUT,
    categories: ["Smart Contract Platform", "Layer 1 (L1)", "Solana Ecosystem"],
    genesisDate: "2020-03-16",
    hashingAlgorithm: null,
    links: { homepage: "https://solana.com/", whitepaper: "https://solana.com/solana-whitepaper.pdf", explorer: "https://explorer.solana.com/" },
    stats: {
      high24h: 277.1 * k,
      low24h: 268.3 * k,
      circulating: 520000000,
      total: 600000000,
      max: null,
      maxInfinite: true,
      ath: 1227.6 * k,
      athDate: "2025-01-19T11:15:27.957Z",
      athChangePct: -77.6,
      atl: 2.1 * k,
      atlDate: "2020-05-11T19:35:23.449Z",
      atlChangePct: 13020.4,
    },
  };
}

function detail(id: string, vs: string, extra: Record<string, unknown> = {}) {
  const k = vs === "usd" ? 1 / 4.19 : vs === "idr" ? 3727 : 1;
  return {
    id,
    symbol: "SOL",
    name: "Solana",
    image: IMG(id),
    rank: 7,
    vs,
    price: PRICE.solana![vs]!,
    change24h: -0.4,
    marketCap: 163.95e9 * k,
    volume24h: 30e9 * k,
    fdv: 176.6e9 * k,
    watchOnly: false,
    stock: false,
    jupiter: jup(SOL_MINT),
    perps: true,
    profile: profile(vs),
    shariah: { enabled: true, ruling: { meeting: 264, date: "2023-01-12", note: null } },
    asOf: NOW(),
    stale: false,
    source: "CoinGecko",
    ...extra,
  };
}

const HOUR = 3_600_000;

/** Candles for a range: three hourly candles, prices in the unit asked for. */
function candles(id: string, vs: string, range: string, extra: Record<string, unknown> = {}) {
  const k = vs === "usd" ? 1 / 4.19 : vs === "idr" ? 3727 : 1;
  const t0 = Date.UTC(2026, 11, 4, 6); // 14:00 in Kuala Lumpur
  const c = (i: number, o: number, h: number, l: number, cl: number) => ({ t: t0 + i * HOUR, o: o * k, h: h * k, l: l * k, c: cl * k, v: 30e9 * k });
  return {
    id,
    vs,
    range,
    intervalMs: HOUR,
    candles: [c(0, 294.6, 300.1, 290.2, 298.4), c(1, 298.4, 307.5, 296, 305.2), c(2, 305.2, 306, 270.1, 273.9)],
    change: range === "1D" ? -0.4 : -10.4,
    asOf: NOW(),
    stale: false,
    source: "CoinGecko",
    ...extra,
  };
}

/** Fake the Market endpoints (lists, coin, candles), recording the queries the page asked for. */
async function fakeMarket(page: import("@playwright/test").Page, asked: string[] = [], opts: { staleCandles?: boolean } = {}) {
  await fakeApi(page, {
    "/api/market": async (route) => {
      const q = new URL(route.request().url()).searchParams;
      asked.push(q.toString());
      await json(route, list(q.get("segment") ?? "top", q.get("vs") ?? "myr"));
    },
    "/api/market/*": async (route) => {
      const url = new URL(route.request().url());
      asked.push(url.pathname + url.search);
      const vs = url.searchParams.get("vs") ?? "myr";
      const id = decodeURIComponent(url.pathname.split("/")[3]!);
      if (id === "not-listed") return json(route, { error: "CoinGecko doesn't list that coin." }, 404);
      if (url.pathname.endsWith("/candles")) {
        return json(route, candles(id, vs, url.searchParams.get("range") ?? "7D", opts.staleCandles ? { stale: true, asOf: "2026-12-05T06:30:00.000Z" } : {}));
      }
      if (id === "nvidia-xstock") {
        return json(route, detail(id, vs, { symbol: "NVDAX", name: "NVIDIA xStock", stock: true, watchOnly: false, jupiter: jup(NVDA_MINT), perps: false }));
      }
      if (id === "tesla-xstock") {
        return json(route, detail(id, vs, { symbol: "TSLAX", name: "Tesla xStock", stock: true, watchOnly: true, jupiter: null, perps: false }));
      }
      if (id === "bitcoin") {
        // No Solana mint from CoinGecko: no Jupiter button. No description either.
        return json(
          route,
          detail(id, vs, { symbol: "BTC", name: "Bitcoin", jupiter: null, profile: { ...profile(vs), description: null, links: { homepage: null, whitepaper: null, explorer: null } } }),
        );
      }
      return json(route, detail(id, vs));
    },
  });
  return asked;
}

test("market lists: top coins in RM, attribution, segments from CoinGecko categories", async ({ page }) => {
  const asked = await fakeMarket(page);
  await page.goto("/market");
  // The tab is called Market and the screen says Market. It used to say
  // Trade, with a Spot/Perpetual switch under it (16 Dec 2026).
  await expect(page.getByRole("heading", { name: "Market", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Trade", exact: true })).toHaveCount(0);
  // Which list you are in is a chip up in the header, next to Activity and
  // Zeke, and it names the list without being opened.
  await expect(page.getByRole("button", { name: "Which list: All" })).toBeVisible();
  // And the search field is on top, on a phone, not behind a floating button.
  await expect(page.getByRole("searchbox", { name: /^Search / })).toBeVisible();
  const sol = page.getByRole("link", { name: /Solana/ });
  await expect(sol).toContainText("RM 275.41");
  await expect(sol).toContainText("−0.4%");
  await expect(page.getByText(/^Price data by CoinGecko · as of \d\d:\d\d$/)).toBeVisible();
  expect(asked[0]).toBe("segment=top&vs=myr");

  // All, Shariah, Stable, plus Stocks named but not pickable while
  // STOCKS_ENABLED is off.
  await page.getByRole("button", { name: /^Which list:/ }).click();
  const menu = page.getByRole("listbox", { name: "Which list" });
  await expect(menu.getByRole("option")).toHaveCount(4);
  await expect(menu.getByRole("option", { name: /^Stocks/ })).toBeDisabled();

  await menu.getByRole("option", { name: /^Stable/ }).click();
  await expect(page.getByText(/^Peg checks run before every Splashz payment/)).toBeVisible();
  // MYRC stays in RM: its peg is RM 1.
  await expect(page.getByRole("link", { name: /MYRC/ })).toContainText("RM 0.9980");
  await expect(page.getByRole("link", { name: /Tether/ })).toContainText("On peg");
  await expect(page.getByRole("link", { name: /USDC/ })).toContainText("Off peg");
});

test("Market reads in the display currency, so one setting moves the whole app", async ({ page }) => {
  const asked = await fakeMarket(page);
  await page.goto("/market");
  // en-MY, so ringgit without anyone choosing it.
  await expect(page.getByRole("link", { name: /Bitcoin/ })).toContainText("RM 216,978.10");
  expect(asked[0]).toBe("segment=top&vs=myr");

  // The MYR/USD toggle that used to live on this screen is gone: Market now
  // follows the one display currency the balance on Home also uses, so the
  // two can never disagree on the same phone.
  await expect(page.getByRole("button", { name: /^Show prices in / })).toHaveCount(0);

  await page.goto("/me/currency");
  await page.getByRole("radio", { name: /^USD/ }).click();
  await page.goto("/market");
  await expect(page.getByRole("link", { name: /Bitcoin/ })).toContainText("US$51,784.66");
  expect(asked).toContain("segment=top&vs=usd");
  // The unit carries into the coin page.
  await expect(page.getByRole("link", { name: /Solana/ })).toHaveAttribute("href", "/market/solana?vs=usd");
});

test("last-good prices say so, with the time", async ({ page }) => {
  await fakeApi(page, { "/api/market": list("top", "myr", true, "2026-12-05T06:30:00.000Z") });
  await page.goto("/market");
  await expect(page.getByRole("status")).toContainText(/Last good prices from \d\d:\d\d\. CoinGecko isn't answering right now\./);
  await expect(page.getByRole("status")).toContainText("Price data by CoinGecko");
});

test("loading skeleton, then an honest error with Try again", async ({ page }) => {
  let calls = 0;
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await fakeApi(page, {
    "/api/market": async (route) => {
      calls += 1;
      if (calls === 1) {
        await gate;
        return json(route, { error: "Prices from CoinGecko are unavailable right now. Try again in a minute." }, 503);
      }
      return json(route, list("top", "myr"));
    },
  });
  await page.goto("/market");
  await expect(page.getByLabel("Loading prices")).toBeVisible();
  release();
  await expect(page.getByText("Couldn't load prices.")).toBeVisible();
  await expect(page.getByRole("link", { name: /Bitcoin/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("link", { name: /Bitcoin/ })).toBeVisible();
});

test("coin detail: price, candle chart, range switch, key stats", async ({ page }) => {
  const asked = await fakeMarket(page);
  await page.goto("/market");
  await page.getByRole("link", { name: /Solana/ }).click();
  await expect(page).toHaveURL(/\/market\/solana$/);
  // The click leaves the mouse where the chart now is; a phone has no hover,
  // so move it off the page before reading the last-candle readout.
  await page.mouse.move(0, 0);
  await expect(page.getByRole("heading", { name: "Solana", exact: true })).toBeVisible();
  await expect(page.getByText("SOL · rank #7")).toBeVisible();
  await expect(page.getByText("RM 275.41", { exact: true })).toBeVisible();
  await expect(page.getByText("−10.4% · past 7 days")).toBeVisible();

  // The chart renders: a canvas inside the labelled chart box, and a readout of the last candle.
  const chart = page.getByRole("img", { name: "Solana price, past 7 days" });
  await expect(chart).toBeVisible();
  await expect(chart.locator("canvas").first()).toBeVisible();
  const readout = page.getByTestId("chart-readout");
  await expect(readout).toContainText("C273.90");
  await expect(readout).toContainText("Fri 4 Dec, 16:00 MYT");
  await expect(readout).toContainText("Vol 24h RM 30.00B");
  await expect.poll(() => asked).toContain("/api/market/solana?vs=myr");
  await expect.poll(() => asked).toContain("/api/market/solana/candles?vs=myr&range=7D");

  // Range switch: new candles, new words, and the range kept in the address.
  const ranges = page.getByRole("radiogroup", { name: "Time range" });
  await expect(ranges.getByRole("radio")).toHaveText(["1D", "7D", "1M", "3M", "1Y", "Max"]);
  await ranges.getByRole("radio", { name: "1D" }).click();
  await expect(page.getByRole("img", { name: "Solana price, past 24 hours" })).toBeVisible();
  await expect(page.getByText("−0.4% · past 24 hours")).toBeVisible();
  await expect.poll(() => asked).toContain("/api/market/solana/candles?vs=myr&range=1D");
  await ranges.getByRole("radio", { name: "3M" }).click();
  await expect(page.getByText("−10.4% · past 3 months")).toBeVisible();
  await expect(page).toHaveURL(/\/market\/solana\?range=3M$/);

  // Candles / Line.
  const type = page.getByRole("radiogroup", { name: "Chart type" });
  await expect(type.getByRole("radio", { name: "Candles" })).toHaveAttribute("aria-checked", "true");
  await type.getByRole("radio", { name: "Line" }).click();
  await expect(type.getByRole("radio", { name: "Line" })).toHaveAttribute("aria-checked", "true");
  // The choice survives a range switch.
  await ranges.getByRole("radio", { name: "1Y" }).click();
  await expect(page.getByText("−10.4% · past year")).toBeVisible();
  await expect(type.getByRole("radio", { name: "Line" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("button", { name: "Fit" })).toBeEnabled();

  const stats = page.locator("[aria-labelledby=stats-heading]");
  await expect(stats.getByText("Market cap")).toBeVisible();
  await expect(stats.getByText("RM 163.95B")).toBeVisible();
  await expect(stats.getByText("Fully diluted")).toBeVisible();
  await expect(stats.getByText("RM 277.10")).toBeVisible();
  await expect(stats.getByText("520M SOL")).toBeVisible();
  await expect(stats.getByText("∞")).toBeVisible();
  await expect(stats.getByText("RM 1,227.60")).toBeVisible();
  await expect(stats.getByText("−77.6% from it")).toBeVisible();
  await expect(page.getByText(/^Price data by CoinGecko/)).toBeVisible();

  await page.getByRole("button", { name: /^Show prices in / }).click();
  await page.getByRole("option", { name: /^USD/ }).click();
  await expect(page.getByText("US$65.73", { exact: true })).toBeVisible();
  await expect.poll(() => asked).toContain("/api/market/solana?vs=usd");
  await expect.poll(() => asked).toContain("/api/market/solana/candles?vs=usd&range=1Y");

  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/market\?vs=usd$/);
});

test("chart attribution: text and a link to TradingView, no chart logo", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/solana");
  const chart = page.getByRole("img", { name: /Solana price/ });
  await expect(chart.locator("canvas").first()).toBeVisible();
  await expect(page.getByText(/^Chart: TradingView Lightweight Charts™, Copyright \(c\) 2025 TradingView, Inc\./)).toBeVisible();
  const link = page.getByRole("link", { name: "tradingview.com" });
  await expect(link).toHaveAttribute("href", "https://www.tradingview.com/");
  await expect(link).toHaveAttribute("rel", /noopener/);
  // attributionLogo is off: the library draws no logo link of its own inside the chart.
  await expect(chart.locator("a")).toHaveCount(0);
});

test("full-screen chart: Expand opens it, RSI adds a pane, Close and Back both close it", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/solana");
  await page.mouse.move(0, 0);
  await expect(page.getByRole("img", { name: "Solana price, past 7 days" }).locator("canvas").first()).toBeVisible();

  await page.getByRole("button", { name: "Expand chart" }).click();
  const full = page.getByRole("dialog", { name: "Solana" });
  await expect(full).toBeVisible();
  await expect(full.getByText("RM 275.41", { exact: true })).toBeVisible();
  await expect(full.getByRole("button", { name: /^Show prices in / })).toBeVisible();
  const chart = full.getByRole("img", { name: "Solana price, past 7 days, full screen" });
  await expect(chart.locator("canvas").first()).toBeVisible();
  await expect(full.getByTestId("chart-readout")).toContainText("C273.90");
  await expect(full.getByRole("radiogroup", { name: "Time range" }).getByRole("radio")).toHaveText(["1D", "7D", "1M", "3M", "1Y", "Max"]);
  await expect(full.getByRole("radiogroup", { name: "Chart type" }).getByRole("radio")).toHaveText(["Candles", "Line", "Area"]);
  // The licence's text attribution stays on screen; still no logo inside the chart.
  await expect(full.getByText(/^Chart: TradingView Lightweight Charts™/)).toBeVisible();
  await expect(chart.locator("a")).toHaveCount(0);
  // Price and volume panes by default.
  await expect(chart).toHaveAttribute("data-panes", "2");

  await full.getByRole("button", { name: "Indicators" }).click();
  const rsi = page.getByRole("switch", { name: /RSI 14/ });
  await expect(rsi).toHaveAttribute("aria-checked", "false");
  await rsi.click();
  await expect(rsi).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(rsi).toBeHidden();
  // Escape closed only the sheet; RSI is a third pane.
  await expect(full).toBeVisible();
  await expect(chart).toHaveAttribute("data-panes", "3");

  await full.getByRole("button", { name: "Close full-screen chart" }).click();
  await expect(full).toBeHidden();
  await expect(page).toHaveURL(/\/market\/solana$/);
  await expect(page.getByRole("heading", { name: "Solana", exact: true })).toBeVisible();

  // Back closes it too, and stays on the coin page. RSI is remembered.
  await page.getByRole("button", { name: "Expand chart" }).click();
  await expect(full).toBeVisible();
  await expect(chart).toHaveAttribute("data-panes", "3");
  await page.goBack();
  await expect(full).toBeHidden();
  await expect(page).toHaveURL(/\/market\/solana$/);
  await expect(page.getByRole("button", { name: "Expand chart" })).toBeVisible();
});

test("rupiah: the currency picker on the list and the coin page, Indonesian number style, WIB times", async ({ page }) => {
  const asked = await fakeMarket(page);
  // Rupiah is now the display currency, picked once for the whole app rather
  // than on this screen (16 Dec 2026).
  await page.goto("/me/currency");
  await page.getByRole("radio", { name: /^IDR/ }).click();
  await page.goto("/market");
  await expect(page.getByRole("link", { name: /Bitcoin/ })).toContainText("Rp 804.053.092");
  expect(asked).toContain("segment=top&vs=idr");
  // The currency is a setting, not a place: it is no longer carried in the
  // address of the list, so a link shared from here does not pin a stranger
  // to the sharer's money. The coin link still passes it along, so tapping
  // through does not flash a price in another currency on the way.
  await expect(page).toHaveURL(/\/market$/);
  const sol = page.getByRole("link", { name: /Solana/ });
  await expect(sol).toHaveAttribute("href", "/market/solana?vs=idr");

  await sol.click();
  await expect(page.getByText("Rp 1.026.361", { exact: true })).toBeVisible();
  await expect.poll(() => asked).toContain("/api/market/solana?vs=idr");
  await expect.poll(() => asked).toContain("/api/market/solana/candles?vs=idr&range=7D");
  // The click left the pointer where the list row was, which can be over the chart; move it off so the readout shows the latest candle.
  await page.mouse.move(0, 0);
  await expect(page.getByTestId("chart-readout")).toContainText("Fri 4 Dec, 15:00 WIB");
  await expect(page.locator("[aria-labelledby=stats-heading]").getByText("Rp 611,04 T")).toBeVisible();

  await page.getByRole("link", { name: "Back" }).click();
  // Back carries the currency the coin page was read in, so the list it
  // returns to is priced the same way it was left.
  await expect(page).toHaveURL(/\/market\?vs=idr$/);
});

test("profile: About from CoinGecko with Read more, categories, links out; the SC Shariah ruling with its source", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/solana");
  const about = page.locator("[aria-labelledby=about-heading]");
  await expect(about.getByRole("heading", { name: "About Solana" })).toBeVisible();
  await expect(about.getByText("From CoinGecko")).toBeVisible();
  await expect(about.getByText(/^Solana is a blockchain built for fast/)).toBeVisible();
  const more = about.getByRole("button", { name: "Read more" });
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await more.click();
  await expect(about.getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
  await expect(about.getByRole("listitem")).toHaveText(["Smart Contract Platform", "Layer 1 (L1)", "Solana Ecosystem"]);
  await expect(about.getByText("16 Mar 2020")).toBeVisible();
  // Plain text only: no links inside the description.
  await expect(about.locator("#about-text a")).toHaveCount(0);

  const links = page.locator("[aria-labelledby=links-heading]");
  for (const [name, href] of [
    ["Website", "https://solana.com/"],
    ["Whitepaper", "https://solana.com/solana-whitepaper.pdf"],
    ["Explorer", "https://explorer.solana.com/"],
  ] as const) {
    const a = links.getByRole("link", { name: new RegExp(`^${name}`) });
    await expect(a).toHaveAttribute("href", href);
    await expect(a).toHaveAttribute("target", "_blank");
    await expect(a).toHaveAttribute("rel", "noopener noreferrer");
  }
  await expect(links.locator("img")).toHaveCount(0);

  const shariah = page.locator("[aria-labelledby=shariah-heading]");
  await expect(shariah.getByRole("heading", { name: "Shariah status" })).toBeVisible();
  await expect(shariah.getByText("Shariah-compliant", { exact: true })).toBeVisible();
  await expect(shariah.getByText("SC Shariah Advisory Council, 264th meeting (12 Jan 2023)")).toBeVisible();
  await expect(shariah.getByRole("link", { name: /sc\.com\.my/ })).toHaveAttribute("href", "https://www.sc.com.my/digital-assets");
});

test("no description from CoinGecko says so plainly, and no links card", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/bitcoin");
  await expect(page.getByText("CoinGecko has no description for this coin.")).toBeVisible();
  await expect(page.locator("[aria-labelledby=links-heading]")).toHaveCount(0);
});

test("last-good candles say so on the coin page, with the time", async ({ page }) => {
  await fakeMarket(page, [], { staleCandles: true });
  await page.goto("/market/solana");
  await expect(page.getByRole("status")).toContainText(/Last good prices from \d\d:\d\d\. CoinGecko isn't answering right now\./);
});

test("a coin page offers Buy, Sell, a regulated exchange and a swap out, with no logos", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/solana");
  const buy = page.locator("[aria-labelledby=buy-heading]");
  await expect(buy.getByRole("heading", { name: "SOL" })).toBeVisible();

  // Buy and Sell are the pair a holder actually wants, side by side (16 Dec).
  await expect(buy.getByRole("button", { name: "Buy", exact: true })).toBeVisible();
  await expect(buy.getByRole("button", { name: "Sell", exact: true })).toBeVisible();
  await expect(buy.getByText("From your own wallet. Splashz never holds your money.")).toBeVisible();

  const swap = buy.getByRole("link", { name: /^Swap in your wallet/ });
  await expect(swap).toHaveAttribute("href", `https://jup.ag/swap?sell=${USDC_MINT}&buy=${SOL_MINT}`);
  await expect(swap).toHaveAttribute("target", "_blank");
  await expect(swap).toHaveAttribute("rel", /noopener/);
  await expect(buy.getByText("Swap USDC for SOL, from your own wallet.")).toBeVisible();

  await expect(buy.getByRole("button", { name: "Buy on a regulated exchange" })).toBeVisible();
  await expect(buy.getByText("With your local money, on an exchange licensed where you live.")).toBeVisible();
  await expect(buy.getByText(/^Splashz doesn't sell crypto and takes no fee; the venue sets its own\.$/)).toBeVisible();
  await expect(buy.locator("img")).toHaveCount(0);
});

test("Buy says plainly that it is not switched on, and never shows a price it does not have", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/solana");
  await page.locator("[aria-labelledby=buy-heading]").getByRole("button", { name: "Buy", exact: true }).click();
  const s = page.getByRole("dialog", { name: "Buy SOL" });
  await expect(s).toBeVisible();
  // No exchange is configured in a test run, which is also how it ships.
  await expect(s.getByText(/Buying inside Splashz isn't switched on yet/)).toBeVisible();
  await expect(s.getByRole("button", { name: "Buy on a regulated exchange" })).toBeVisible();
  // Nothing numeric is offered: no price, no fee, no units.
  await expect(s.getByText(/\d/)).toHaveCount(0);
});

test("no Solana mint from CoinGecko: no Jupiter button, the regulated exchanges stay", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/bitcoin");
  const buy = page.locator("[aria-labelledby=buy-heading]");
  await expect(buy.getByRole("heading", { name: "BTC" })).toBeVisible();
  await expect(buy.getByRole("link", { name: /Swap in your wallet/ })).toHaveCount(0);
  await expect(buy.getByRole("button", { name: "Buy on a regulated exchange" })).toBeVisible();
  await expect(buy.getByText(/the venue sets its own\.$/)).toBeVisible();
});

test("Buy on a regulated exchange opens SC-registered exchanges in new tabs; Splashz isn't the seller", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/solana");
  await page.getByRole("button", { name: "Buy on a regulated exchange" }).click();
  const s = sheet(page, "Buy SOL on a regulated exchange");
  await expect(s).toBeVisible();
  await expect(s.getByText("Splashz doesn't sell crypto. Pick an exchange licensed where you live.")).toBeVisible();
  for (const [name, href] of [
    ["Hata", "https://hata.io/home"],
    ["Luno Malaysia", "https://www.luno.com/en/my"],
    ["MX Global", "https://mxglobal.com.my/"],
    ["SINEGY DAX", "https://sinegy.com/"],
    ["Kinetic DAX", "https://kdx.com.my/"],
  ] as const) {
    const link = s.getByRole("link", { name: new RegExp(`^${name}`) });
    await expect(link).toHaveAttribute("href", href);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
  }
  await expect(s.getByText(/You'll leave Splashz\..*Splashz takes no fee\./)).toBeVisible();
  await expect(s.getByText(/List as of 5 Dec 2026/)).toBeVisible();
  await expect(s.getByRole("link", { name: "Show my address" })).toHaveAttribute("href", "/receive");
  // No logos: badges are text.
  await expect(s.locator("img")).toHaveCount(0);
  await s.getByRole("button", { name: "Not now" }).click();
  await expect(s).toBeHidden();
});

test("perps: no Trade perps button while PERPS_ENABLED is off, even for a coin Jupiter Perps lists", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/solana");
  // The fixture says perps: true for Solana; the flag (off in this build) still wins.
  await expect(page.getByRole("heading", { name: "Solana", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Trade perps" })).toHaveCount(0);
  await expect(page.getByText(/Jupiter Perps/)).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "You're leaving Splashz" })).toHaveCount(0);
});

test("tokenized stocks: Jupiter only, with the country note; no exchanges, no perps", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/nvidia-xstock");
  await expect(page.getByRole("heading", { name: "NVIDIA xStock", exact: true })).toBeVisible();
  const buy = page.locator("[aria-labelledby=buy-heading]");
  await expect(buy.getByRole("link", { name: /^Swap in your wallet/ })).toHaveAttribute("href", `https://jup.ag/swap?sell=${USDC_MINT}&buy=${NVDA_MINT}`);
  await expect(buy.getByText(/Where stocks can be traded is decided by the venue, not by Splashz\. Not available in every country\./)).toBeVisible();
  await expect(buy.getByRole("link", { name: /Hata/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Buy on a regulated exchange" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Trade perps" })).toHaveCount(0);
});

test("a stock with no verified Solana token is watch-only", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/tesla-xstock");
  await expect(page.getByRole("heading", { name: "Tesla xStock", exact: true })).toBeVisible();
  await expect(page.getByText(/^Watch only\. CoinGecko lists no Solana token for this stock/)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Buy/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Buy/ })).toHaveCount(0);
});

test("a coin CoinGecko doesn't list says so", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/not-listed");
  await expect(page.getByText("Couldn't load this coin.")).toBeVisible();
  await expect(page.getByText("CoinGecko doesn't list that coin.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Market" })).toHaveAttribute("href", "/market");
});

for (const path of ["/market", "/market/solana", "/market/nvidia-xstock"]) {
  test(`touch targets are at least 44 px: ${path}`, async ({ page }) => {
    await fakeMarket(page);
    await page.goto(path);
    await expect(page.getByText(/Price data by CoinGecko/)).toBeVisible();
    const small = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>("button, a[href], [role=radio], [role=tab]"))
        .filter((el) => {
          // Layout size, not getBoundingClientRect: entrance animations scale
          // elements for a moment, which isn't their real touch size.
          const w = el.offsetWidth, h = el.offsetHeight;
          if (w === 0 || h === 0) return false;
          if (el.tagName === "A" && getComputedStyle(el).display === "inline") return false;
          return h < 44 || w < 44;
        })
        .map((el) => el.textContent?.trim().slice(0, 30)),
    );
    expect(small).toEqual([]);
  });
}
