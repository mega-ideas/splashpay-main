import type { Locator, Page } from "@playwright/test";
import { test, expect, signIn, fakeApi, json, defaults } from "./fixtures/api";

// The selected option in every sliding switch is visible (round 1, A1). The
// pill is `.btn-primary absolute inset-0`; when `.btn-primary`'s own
// `position: relative` beat the utility, the pill collapsed to nothing and
// left white text on no background. Checked in both themes.

/** WCAG relative luminance of an "rgb(r, g, b)" / "rgba(...)" string. */
function luminance(css: string): number {
  const m = css.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  if (!m) throw new Error(`Not an rgb colour: ${css}`);
  const channel = (v: string | undefined) => {
    const c = Number(v) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(m[1]) + 0.7152 * channel(m[2]) + 0.0722 * channel(m[3]);
}

function contrast(fg: string, bg: string): number {
  const [a, b] = [luminance(fg), luminance(bg)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * The selected control's pill is at least 24px wide and as tall as the
 * control, has a real background colour, and its label reads at 4.5:1.
 */
async function expectVisiblePill(selected: Locator, what: string) {
  await expect(selected, what).toBeVisible();
  const pill = selected.locator(".btn-primary").first();
  await expect(pill, `${what}: pill`).toBeVisible();
  // The pill slides into place (a layout animation), so poll until it has settled.
  await expect
    .poll(async () => {
      const [b, p] = await Promise.all([selected.boundingBox(), pill.boundingBox()]);
      return b && p ? { width: p.width, tall: p.height >= b.height - 1 } : null;
    }, `${what}: pill size`)
    .toMatchObject({ tall: true });
  const box = (await pill.boundingBox())!;
  expect(box.width, `${what}: pill width`).toBeGreaterThanOrEqual(24);

  const colours = await selected.evaluate((el) => {
    const pill = el.querySelector(".btn-primary")!;
    return { bg: getComputedStyle(pill).backgroundColor, fg: getComputedStyle(el).color };
  });
  expect(colours.bg, `${what}: pill background`).not.toMatch(/transparent|rgba\(0, 0, 0, 0\)/);
  expect(contrast(colours.fg, colours.bg), `${what}: contrast ${colours.fg} on ${colours.bg}`).toBeGreaterThanOrEqual(4.5);
}

const checkedRadio = (scope: Page | Locator, group: string) => scope.getByRole("radiogroup", { name: group }).getByRole("radio", { checked: true });

test("Market: the selected segment pill shows", async ({ page }) => {
  await page.goto("/market");
  const tabs = page.getByRole("tablist", { name: "Market lists" });
  await expectVisiblePill(tabs.getByRole("tab", { selected: true }), "Market segment (Coins)");
  await tabs.getByRole("tab", { name: "Stablecoins" }).click();
  await expectVisiblePill(tabs.getByRole("tab", { selected: true }), "Market segment (Stablecoins)");
});

test("Coin detail: range and chart-type pills show, in the page and full screen", async ({ page }) => {
  // The chart only draws candles that match the range it asked for, so the fake echoes the range.
  await fakeApi(page, {
    "/api/market/*/candles": (route) => {
      const url = new URL(route.request().url());
      return json(route, { ...defaults["/api/market/*/candles"], range: url.searchParams.get("range") ?? "7D", vs: url.searchParams.get("vs") ?? "myr" });
    },
  });
  await page.goto("/market/solana");
  await expectVisiblePill(checkedRadio(page, "Time range"), "Range (7D)");
  await expectVisiblePill(checkedRadio(page, "Chart type"), "Chart type (Candles)");
  await page.getByRole("radiogroup", { name: "Time range" }).getByRole("radio", { name: "1M" }).click();
  await expectVisiblePill(checkedRadio(page, "Time range"), "Range (1M)");

  await page.getByRole("button", { name: "Expand chart" }).click();
  const full = page.getByTestId("chart-full");
  await expect(full).toBeVisible();
  await expectVisiblePill(checkedRadio(full, "Time range"), "Full-screen range");
  await expectVisiblePill(checkedRadio(full, "Chart type"), "Full-screen chart type");
});

test("Assets: the unit pill (MYR) shows", async ({ page }) => {
  await signIn(page);
  await page.goto("/assets");
  await expectVisiblePill(checkedRadio(page, "Show in"), "Assets unit (MYR)");
  await page.getByRole("radio", { name: "USD" }).click();
  await expectVisiblePill(checkedRadio(page, "Show in"), "Assets unit (USD)");
});
