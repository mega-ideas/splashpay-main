import { test, expect, fakeApi, json, NOW } from "./fixtures/api";
import { sheet } from "./fixtures/ui";

// Market reads CoinGecko through /api/market. Every answer here is a fixture;
// coin images point at CoinGecko's host, which the fixtures block, so the
// ticker badges show instead.

const IMG = (n: string) => `https://coin-images.coingecko.com/coins/images/1/large/${n}.png`;

function row(id: string, symbol: string, name: string, price: number, change: number, rank: number | null, extra: Record<string, unknown> = {}) {
  return { id, symbol, name, image: IMG(id), price, change24h: change, rank, spark: [1, 1.2, 1.1, 1.4, 1.3], peg: null, ...extra };
}

const ROWS: Record<string, (vs: string) => unknown[]> = {
  top: (vs) => [
    row("bitcoin", "BTC", "Bitcoin", vs === "usd" ? 51784.66 : 216978.1, -1.1, 1),
    row("solana", "SOL", "Solana", vs === "usd" ? 65.73 : 275.41, -0.4, 7),
  ],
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

function detail(id: string, vs: string, range: string, extra: Record<string, unknown> = {}) {
  const usd = vs === "usd";
  return {
    id,
    symbol: "SOL",
    name: "Solana",
    image: IMG(id),
    rank: 7,
    vs,
    range,
    price: usd ? 65.73 : 275.41,
    change24h: -0.4,
    marketCap: usd ? 39.13e9 : 163.95e9,
    volume24h: usd ? 7.16e9 : 30e9,
    fdv: usd ? 42.15e9 : 176.6e9,
    watchOnly: false,
    perps: true,
    chart: { points: [[1, usd ? 70.31 : 294.6], [2, usd ? 73.4 : 307.5], [3, usd ? 65.38 : 273.9]], change: range === "24H" ? -0.4 : -10.4 },
    asOf: NOW(),
    stale: false,
    source: "CoinGecko",
    ...extra,
  };
}

/** Fake both Market endpoints, recording the queries the page asked for. */
async function fakeMarket(page: import("@playwright/test").Page, asked: string[] = []) {
  await fakeApi(page, {
    "/api/market": async (route) => {
      const q = new URL(route.request().url()).searchParams;
      asked.push(q.toString());
      await json(route, list(q.get("segment") ?? "top", q.get("vs") ?? "myr"));
    },
    "/api/market/*": async (route) => {
      const url = new URL(route.request().url());
      asked.push(url.pathname + url.search);
      const id = decodeURIComponent(url.pathname.split("/").pop()!);
      if (id === "nvidia-xstock") {
        return json(route, detail(id, url.searchParams.get("vs") ?? "myr", url.searchParams.get("range") ?? "7D", { symbol: "NVDAX", name: "NVIDIA xStock", watchOnly: true, perps: false }));
      }
      if (id === "not-listed") return json(route, { error: "CoinGecko doesn't list that coin." }, 404);
      return json(route, detail(id, url.searchParams.get("vs") ?? "myr", url.searchParams.get("range") ?? "7D"));
    },
  });
  return asked;
}

test("market lists: top coins in RM, attribution, segments from CoinGecko categories", async ({ page }) => {
  const asked = await fakeMarket(page);
  await page.goto("/market");
  await expect(page.getByRole("heading", { name: "Market" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Top coins" })).toHaveAttribute("aria-selected", "true");
  const sol = page.getByRole("link", { name: /Solana/ });
  await expect(sol).toContainText("RM 275.41");
  await expect(sol).toContainText("−0.4%");
  await expect(page.getByText(/^Price data by CoinGecko · as of \d\d:\d\d$/)).toBeVisible();
  expect(asked[0]).toBe("segment=top&vs=myr");

  await page.getByRole("tab", { name: "Solana" }).click();
  await expect(page.getByRole("link", { name: /Jupiter/ })).toContainText("+5.4%");
  expect(asked).toContain("segment=solana&vs=myr");
  await expect(page).toHaveURL(/\/market\?segment=solana$/);

  await page.getByRole("tab", { name: "Stocks" }).click();
  await expect(page.getByText(/^Watch only\. Tokenized US stocks on Solana\./)).toBeVisible();
  await expect(page.getByRole("link", { name: /NVIDIA xStock/ })).toContainText("NVDAX · xStocks");

  await page.getByRole("tab", { name: "Stablecoins" }).click();
  await expect(page.getByText(/^Peg checks run before every Splash payment/)).toBeVisible();
  // MYRC stays in RM: its peg is RM 1.
  await expect(page.getByRole("link", { name: /MYRC/ })).toContainText("RM 0.9980");
  await expect(page.getByRole("link", { name: /Tether/ })).toContainText("On peg");
  await expect(page.getByRole("link", { name: /USDC/ })).toContainText("Off peg");
});

test("RM / US$ switch asks CoinGecko for US$ prices", async ({ page }) => {
  const asked = await fakeMarket(page);
  await page.goto("/market");
  await expect(page.getByRole("link", { name: /Bitcoin/ })).toContainText("RM 216,978.10");
  await page.getByRole("radio", { name: "US$" }).click();
  await expect(page.getByRole("radio", { name: "US$" })).toHaveAttribute("aria-checked", "true");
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

test("coin detail: price, chart ranges, key stats", async ({ page }) => {
  const asked = await fakeMarket(page);
  await page.goto("/market");
  await page.getByRole("link", { name: /Solana/ }).click();
  await expect(page).toHaveURL(/\/market\/solana$/);
  await expect(page.getByRole("heading", { name: "Solana" })).toBeVisible();
  await expect(page.getByText("SOL · rank #7")).toBeVisible();
  await expect(page.getByText("RM 275.41", { exact: true })).toBeVisible();
  await expect(page.getByText("−10.4% · past 7 days")).toBeVisible();
  await expect(page.getByRole("img", { name: "Solana price, past 7 days" })).toBeVisible();
  await expect(page.getByText("Market cap")).toBeVisible();
  await expect(page.getByText("RM 163.95B")).toBeVisible();
  await expect(page.getByText("Fully diluted")).toBeVisible();
  await expect(page.getByText(/^Price data by CoinGecko/)).toBeVisible();

  const ranges = page.getByRole("radiogroup", { name: "Time range" });
  await ranges.getByRole("radio", { name: "24H" }).click();
  await expect(page.getByRole("img", { name: "Solana price, past 24 hours" })).toBeVisible();
  await expect(page.getByText("−0.4% · past 24 hours")).toBeVisible();
  expect(asked).toContain("/api/market/solana?vs=myr&range=24H");

  await page.getByRole("radio", { name: "US$" }).click();
  await expect(page.getByText("US$65.73", { exact: true })).toBeVisible();
  expect(asked).toContain("/api/market/solana?vs=usd&range=24H");

  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/market\?vs=usd$/);
});

test("Buy opens SC-registered exchanges in new tabs; Splash isn't the seller", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/solana");
  await page.getByRole("button", { name: "Buy SOL" }).click();
  const s = sheet(page, "Buy SOL on a regulated exchange");
  await expect(s).toBeVisible();
  await expect(s.getByText(/Splash Pay doesn't sell crypto\. These exchanges are registered with the Securities Commission Malaysia\./)).toBeVisible();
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
  await expect(s.getByText(/You'll leave Splash\..*Splash takes no fee\./)).toBeVisible();
  await expect(s.getByText(/List as of 5 Dec 2026/)).toBeVisible();
  await expect(s.getByRole("link", { name: "Show my address" })).toHaveAttribute("href", "/receive");
  // No logos: badges are text.
  await expect(s.locator("img")).toHaveCount(0);
  await s.getByRole("button", { name: "Not now" }).click();
  await expect(s).toBeHidden();
});

test("perps is a warning and a link out, only after the risk box is ticked", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/solana");
  await page.getByRole("button", { name: "Trade perps" }).click();
  const s = sheet(page, "You're leaving Splash Pay");
  await expect(s).toBeVisible();
  await expect(s.getByText(/Jupiter Perps.*an external app\. Splash doesn't run, check or protect these trades\./)).toBeVisible();
  await expect(s.getByText("Leverage can wipe out your whole deposit in minutes.")).toBeVisible();
  await expect(s.getByRole("button", { name: "Continue" })).toBeDisabled();
  await s.getByRole("checkbox", { name: /I understand how perpetual futures work/ }).check();
  const go = s.getByRole("link", { name: "Continue" });
  await expect(go).toHaveAttribute("href", "https://jup.ag/perps");
  await expect(go).toHaveAttribute("target", "_blank");
  await s.getByRole("button", { name: "Stay here" }).click();
  await expect(s).toBeHidden();
});

test("tokenized stocks are watch-only: no Buy, no perps", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/nvidia-xstock");
  await expect(page.getByRole("heading", { name: "NVIDIA xStock" })).toBeVisible();
  await expect(page.getByText(/^Watch only\. Tokenized stocks aren't offered to users in Malaysia/)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Buy/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Trade perps" })).toHaveCount(0);
});

test("a coin CoinGecko doesn't list says so", async ({ page }) => {
  await fakeMarket(page);
  await page.goto("/market/not-listed");
  await expect(page.getByText("Couldn't load this coin.")).toBeVisible();
  await expect(page.getByText("CoinGecko doesn't list that coin.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Market" })).toHaveAttribute("href", "/market");
});

for (const path of ["/market", "/market/solana"]) {
  test(`touch targets are at least 44 px: ${path}`, async ({ page }) => {
    await fakeMarket(page);
    await page.goto(path);
    await expect(page.getByText(/Price data by CoinGecko/)).toBeVisible();
    const small = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>("button, a[href], [role=radio], [role=tab]"))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return false;
          if (el.tagName === "A" && getComputedStyle(el).display === "inline") return false;
          return r.height < 44 || r.width < 44;
        })
        .map((el) => el.textContent?.trim().slice(0, 30)),
    );
    expect(small).toEqual([]);
  });
}
