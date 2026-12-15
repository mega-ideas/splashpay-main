import { test, expect, fakeApi, json, NOW } from "./fixtures/api";

// The Coins tab: what Malaysians can buy with ringgit on Hata or Luno, with the
// SC Shariah Advisory Council's rulings. Every CoinGecko answer is a fixture.

const SC_URL = "https://www.sc.com.my/digital-assets";

function row(id: string, symbol: string, name: string, price: number, rank: number) {
  return { id, symbol, name, image: null, price, change24h: 1.2, rank, spark: [1, 1.1, 1.05], peg: null };
}

/** The Coins list as the server sends it: everything on Hata or Luno, by market cap. */
const COINS = [
  row("bitcoin", "BTC", "Bitcoin", 216978.1, 1),
  row("binancecoin", "BNB", "BNB", 3600.5, 5),
  row("solana", "SOL", "Solana", 275.41, 7),
  row("dogecoin", "DOGE", "Dogecoin", 0.71, 13),
  row("bittensor", "TAO", "Bittensor", 1500.2, 43),
  row("polygon-ecosystem-token", "POL", "POL (ex-MATIC)", 0.9, 79),
];

function detail(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    symbol: "SOL",
    name: "Solana",
    image: null,
    rank: 7,
    vs: "myr",
    price: 275.41,
    change24h: -0.4,
    marketCap: 163.95e9,
    volume24h: 30e9,
    fdv: 176.6e9,
    watchOnly: false,
    stock: false,
    jupiter: null,
    perps: false,
    profile: null,
    shariah: { enabled: true, ruling: null },
    asOf: NOW(),
    stale: false,
    source: "CoinGecko",
    ...extra,
  };
}

const DETAILS: Record<string, Record<string, unknown>> = {
  solana: detail("solana", { shariah: { enabled: true, ruling: { meeting: 264, date: "2023-01-12", note: null } } }),
  "polygon-ecosystem-token": detail("polygon-ecosystem-token", {
    symbol: "POL",
    name: "POL (ex-MATIC)",
    shariah: { enabled: true, ruling: { meeting: 271, date: "2023-08-10", note: "The ruling names Polygon (MATIC); Hata and Luno apply it to POL." } },
  }),
  dogecoin: detail("dogecoin", { symbol: "DOGE", name: "Dogecoin" }),
  bittensor: detail("bittensor", { symbol: "TAO", name: "Bittensor" }),
  "usd-coin": detail("usd-coin", { symbol: "USDC", name: "USDC" }),
  // Same coin as Bitcoin, under its own id so the page accepts the data for this address.
  "kill-switch": detail("kill-switch", { symbol: "BTC", name: "Bitcoin", shariah: { enabled: false, ruling: null } }),
};

async function fakeCoins(page: import("@playwright/test").Page, asked: string[] = []) {
  await fakeApi(page, {
    "/api/market": async (route) => {
      const q = new URL(route.request().url()).searchParams;
      asked.push(q.toString());
      const segment = q.get("segment") ?? "top";
      await json(route, { segment, vs: q.get("vs") ?? "myr", rows: segment === "top" ? COINS : [], asOf: NOW(), stale: false, source: "CoinGecko" });
    },
    "/api/market/*": async (route) => {
      const id = decodeURIComponent(new URL(route.request().url()).pathname.split("/")[3]!);
      const d = DETAILS[id];
      return d ? json(route, d) : json(route, { error: "CoinGecko doesn't list that coin." }, 404);
    },
  });
  return asked;
}


/**
 * The one picker above the list. It replaced a row of segment tabs and a row
 * of Shariah chips, so these two helpers stand in for both.
 */
async function pickList(page: import("@playwright/test").Page, label: string) {
  await page.getByRole("button", { name: /^Which list:/ }).click();
  await page.getByRole("option", { name: new RegExp(`^${label}`) }).click();
}

/** The chip says which list is showing without anything being opened. */
function currentList(page: import("@playwright/test").Page, label: string) {
  return page.getByRole("button", { name: `Which list: ${label}` });
}

/** The search field is on the page from the start now, on every size. */
async function openSearch(page: import("@playwright/test").Page, label = "Search coins") {
  return page.getByRole("searchbox", { name: label });
}

test("Coins: everything by default, Shariah chips on the ruled ones, and the SC source", async ({ page }) => {
  const asked = await fakeCoins(page);
  await page.goto("/market");
  // The list opens unfiltered: screening is a choice, not the shape of the market.
  await expect(currentList(page, "All")).toBeVisible();
  // Poll rather than read once: the picker can paint before the fetch it
  // triggered has been recorded, and did on a dark run once the nav started
  // loading its own icons. What matters is the query the list asks for, not
  // whether it had landed by the time the button appeared.
  await expect.poll(() => asked[0], { message: "first coins query" }).toBe("segment=top&vs=myr");

  const rows = page.getByRole("region", { name: "Coin list" }).getByRole("listitem");
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(0)).toContainText("Bitcoin");
  for (const name of [/Bitcoin/, /Solana/, /POL/]) {
    await expect(page.getByRole("link", { name }).getByText("Shariah", { exact: true })).toBeVisible();
  }
  // A coin with no ruling is listed, and simply carries no chip.
  await expect(page.getByRole("link", { name: /Dogecoin/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Dogecoin/ }).getByText("Shariah", { exact: true })).toHaveCount(0);

  // The note stopped naming Malaysian exchanges when the app stopped being
  // Malaysia-only (16 Dec 2026). The Shariah source below it still names where
  // the lists and the ruling come from, which is the part that is a claim.
  await expect(page.getByText("Live prices for coins, stocks and more on Solana.")).toBeVisible();
  const source = page.getByText(/^Shariah status: SC Shariah Advisory Council · Lists from Hata and Luno, checked 5 Dec 2026$/);
  await expect(source).toBeVisible();
  const sc = source.getByRole("link", { name: "SC Shariah Advisory Council" });
  await expect(sc).toHaveAttribute("href", SC_URL);
  await expect(sc).toHaveAttribute("target", "_blank");
  await expect(sc).toHaveAttribute("rel", /noopener/);
  await expect(page.getByText(/halal|haram|not compliant|non-compliant/i)).toHaveCount(0);
});

test("Shariah: only ruled coins, and the choice is kept in the address", async ({ page }) => {
  const asked = await fakeCoins(page);
  await page.goto("/market");
  await pickList(page, "Shariah");
  await expect(currentList(page, "Shariah")).toBeVisible();
  await expect(page).toHaveURL(/\/market\?filter=shariah$/);
  // Filtering is local: no second CoinGecko list call.
  expect(asked.filter((q) => q.startsWith("segment=top"))).toHaveLength(1);

  const rows = page.getByRole("region", { name: "Coin list" }).getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(page.getByRole("link", { name: /Dogecoin/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Bitcoin/ }).getByText("Shariah", { exact: true })).toBeVisible();

  // It survives a reload, and going back to All clears it from the address.
  await page.reload();
  await expect(currentList(page, "Shariah")).toBeVisible();
  await pickList(page, "All");
  await expect(page).toHaveURL(/\/market$/);
  await expect(page.getByRole("link", { name: /Dogecoin/ })).toBeVisible();
});

test("old ?segment links open the right list, and Stablecoins carries no Shariah source", async ({ page }) => {
  await fakeCoins(page);
  await page.goto("/market?segment=top");
  await expect(currentList(page, "All")).toBeVisible();
  await expect(page.getByRole("link", { name: /Solana/ })).toBeVisible();
  // Stocks waits for STOCKS_ENABLED (round 1). The menu names it so the shape
  // of the market is honest, marked "Coming next" and impossible to pick, and
  // an old link lands on the coins list rather than an empty one.
  await page.goto("/market?segment=stocks");
  await expect(currentList(page, "All")).toBeVisible();
  await page.getByRole("button", { name: /^Which list:/ }).click();
  const stocks = page.getByRole("option", { name: /^Stocks/ });
  await expect(stocks).toContainText("Coming next");
  await expect(stocks).toBeDisabled();
  await page.keyboard.press("Escape");
  await pickList(page, "Stable");
  await expect(currentList(page, "Stable")).toBeVisible();
  await expect(page.getByText(/^Shariah status:/)).toHaveCount(0);
});

test("coin detail: the SC ruling with meeting and date, the SC link, Hata and Luno", async ({ page }) => {
  await fakeCoins(page);
  await page.goto("/market/solana");
  const card = page.locator("[aria-labelledby=shariah-heading]");
  await expect(card.getByRole("heading", { name: "Shariah status" })).toBeVisible();
  await expect(card.getByText("Shariah-compliant", { exact: true })).toBeVisible();
  await expect(card.getByText("SC Shariah Advisory Council, 264th meeting (12 Jan 2023)")).toBeVisible();
  const sc = card.getByRole("link", { name: /sc\.com\.my/ });
  await expect(sc).toHaveAttribute("href", SC_URL);
  await expect(sc).toHaveAttribute("target", "_blank");
  await expect(card.getByText("Coming soon")).toHaveCount(0);

  const buy = page.locator("[aria-labelledby=buy-heading]");
  await buy.getByRole("button", { name: "Buy on a regulated exchange" }).click();
  const sheet = page.getByRole("dialog", { name: "Buy SOL on a regulated exchange" });
  await expect(sheet.getByRole("radio", { name: "Malaysia" })).toHaveAttribute("aria-checked", "true");
  const list = sheet.getByRole("list", { name: "Exchanges in Malaysia" });
  // Exchanges that list the coin come first, with a chip.
  const hata = list.getByRole("link", { name: /^Hata/ });
  await expect(hata).toHaveAttribute("href", /^https:\/\//);
  await expect(hata).toHaveAttribute("target", "_blank");
  await expect(hata.getByText("Lists SOL")).toBeVisible();
  const luno = list.getByRole("link", { name: /^Luno Malaysia/ });
  await expect(luno).toHaveAttribute("href", "https://www.luno.com/en/my");
  await expect(luno).toHaveAttribute("rel", /noopener/);
  await expect(list.getByRole("listitem")).toHaveCount(5);
  await expect(sheet.getByText(/^List as of 5 Dec 2026, from the Securities Commission Malaysia/)).toBeVisible();

  // Another country shows that regulator's list, and the choice is remembered.
  await sheet.getByRole("radio", { name: "Indonesia" }).click();
  await expect(sheet.getByRole("list", { name: "Exchanges in Indonesia" }).getByRole("link", { name: /^Indodax/ })).toHaveAttribute("href", "https://indodax.com");
  await expect(sheet.getByText(/from the Otoritas Jasa Keuangan \(OJK\)/)).toBeVisible();
  await sheet.getByRole("radio", { name: "Vietnam" }).click();
  await expect(sheet.getByText(/no exchange has a final licence yet/)).toBeVisible();
  await expect(sheet.getByText(/We don't know of an exchange licensed in Vietnam yet/)).toBeVisible();
  await page.reload();
  await page.locator("[aria-labelledby=buy-heading]").getByRole("button", { name: "Buy on a regulated exchange" }).click();
  await expect(page.getByRole("dialog", { name: "Buy SOL on a regulated exchange" }).getByRole("radio", { name: "Vietnam" })).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("img[src*=logo]")).toHaveCount(0);
});

test("POL: the ruling names Polygon (MATIC), with the note", async ({ page }) => {
  await fakeCoins(page);
  await page.goto("/market/polygon-ecosystem-token");
  const card = page.locator("[aria-labelledby=shariah-heading]");
  await expect(card.getByText("SC Shariah Advisory Council, 271st meeting (10 Aug 2023)")).toBeVisible();
  await expect(card.getByText("The ruling names Polygon (MATIC); Hata and Luno apply it to POL.")).toBeVisible();
});

test("no SC ruling: says so neutrally, never a verdict; Hata only, no Luno button", async ({ page }) => {
  await fakeCoins(page);
  await page.goto("/market/dogecoin");
  const card = page.locator("[aria-labelledby=shariah-heading]");
  await expect(card.getByText("No SC Shariah ruling yet")).toBeVisible();
  await expect(card.getByText("The SC Shariah Advisory Council hasn't ruled on this coin. That isn't a verdict either way.")).toBeVisible();
  await expect(card.getByRole("link", { name: /sc\.com\.my/ })).toHaveAttribute("href", SC_URL);
  await expect(card.getByText("Shariah-compliant")).toHaveCount(0);
  await expect(page.getByText(/halal|haram|not compliant|non-compliant/i)).toHaveCount(0);

  await page.locator("[aria-labelledby=buy-heading]").getByRole("button", { name: "Buy on a regulated exchange" }).click();
  const list = page.getByRole("list", { name: "Exchanges in Malaysia" });
  await expect(list.getByRole("link", { name: /^Hata/ }).getByText("Lists DOGE")).toBeVisible();
  await expect(list.getByRole("link", { name: /^Luno Malaysia/ }).getByText("Doesn't list DOGE yet")).toBeVisible();
});

test("Luno only: Luno first with a chip, Hata says it doesn't list it", async ({ page }) => {
  await fakeCoins(page);
  await page.goto("/market/bittensor");
  await page.locator("[aria-labelledby=buy-heading]").getByRole("button", { name: "Buy on a regulated exchange" }).click();
  const links = page.getByRole("list", { name: "Exchanges in Malaysia" }).getByRole("link");
  await expect(links.first()).toContainText("Luno Malaysia");
  await expect(links.first().getByText("Lists TAO")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Hata/ }).getByText("Doesn't list TAO yet")).toBeVisible();
});

test("kill switch: with Shariah status off, the coin page shows nothing about Shariah", async ({ page }) => {
  await fakeCoins(page);
  await page.goto("/market/kill-switch");
  await expect(page.getByRole("heading", { name: "Bitcoin", exact: true })).toBeVisible();
  await expect(page.locator("[aria-labelledby=shariah-heading]")).toHaveCount(0);
  await expect(page.getByText(/shariah/i)).toHaveCount(0);
});

for (const path of ["/market", "/market?filter=all", "/market/solana", "/market/dogecoin"]) {
  test(`Coins touch targets are at least 44 px: ${path}`, async ({ page }) => {
    await fakeCoins(page);
    await page.goto(path);
    await expect(page.getByText(/Price data by CoinGecko/)).toBeVisible();
    const small = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>("button, a[href], [role=radio], [role=tab]"))
        .filter((el) => {
          const w = el.offsetWidth,
            h = el.offsetHeight;
          if (w === 0 || h === 0) return false;
          if (el.tagName === "A" && getComputedStyle(el).display === "inline") return false;
          return h < 44 || w < 44;
        })
        .map((el) => el.textContent?.trim().slice(0, 30)),
    );
    expect(small).toEqual([]);
  });
}

test("Search coins narrows the list, clears back, and says so when nothing matches", async ({ page }) => {
  const asked = await fakeCoins(page);
  await page.goto("/market?filter=all");
  const rows = page.getByRole("region", { name: "Coin list" }).getByRole("listitem");
  await expect(rows).toHaveCount(6);

  const search = await openSearch(page);
  await expect(search).toBeVisible();
  // Mobile-first: the field is a real target, not a hairline.
  const box = await search.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);

  await search.fill("btc");
  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0)).toContainText("Bitcoin");

  // The name works as well as the symbol, and case does not matter.
  await search.fill("DOGE");
  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0)).toContainText("Dogecoin");

  await search.fill("");
  await expect(rows).toHaveCount(6);

  // A miss is a miss, not "CoinGecko has nothing": the list is full, the
  // query just found none of it. And the attribution stays on screen.
  await search.fill("zzzz");
  await expect(rows).toHaveCount(0);
  await expect(page.getByText(/No coin here matches/)).toBeVisible();
  await expect(page.getByText(/CoinGecko has nothing in this list/)).toHaveCount(0);
  await expect(page.getByText(/Price data by CoinGecko/)).toBeVisible();

  // Typing never refetches: CoinGecko is asked once, for the page itself.
  expect(asked).toHaveLength(1);
});

test("the search is a glance, not a place: it stays out of the URL", async ({ page }) => {
  await fakeCoins(page);
  await page.goto("/market?filter=all");
  await (await openSearch(page)).fill("btc");
  await expect(page.getByRole("region", { name: "Coin list" }).getByRole("listitem")).toHaveCount(1);
  await expect(page).toHaveURL(/\/market\?filter=all$/);
});
