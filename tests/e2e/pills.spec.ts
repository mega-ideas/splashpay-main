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

/** A control the eye can find: visible, on a real background, label at 4.5:1. */
async function expectReadable(el: Locator, what: string) {
  await expect(el, what).toBeVisible();
  const colours = await el.evaluate((n) => {
    const cs = getComputedStyle(n as HTMLElement);
    return { bg: cs.backgroundColor, fg: cs.color };
  });
  expect(colours.bg, `${what}: background`).not.toMatch(/transparent|rgba\(0, 0, 0, 0\)/);
  expect(contrast(colours.fg, colours.bg), `${what}: contrast ${colours.fg} on ${colours.bg}`).toBeGreaterThanOrEqual(4.5);
}

// Market dropped its segment tabs for a picker (14 Dec), so there is no
// sliding pill left to collapse here. The same question still matters in the
// new shape: can you see which list you are on, before and after opening the
// menu. The trigger is a solid btn-secondary, so its label is held to 4.5:1.
// The chosen row inside the menu is marked with --accent-soft, which is a
// solid hex in light but 16% alpha in dark - compositing that against the
// glass behind it would be guesswork, so the row is held to the thing that
// actually breaks: it must carry a background, and one its neighbours do not.
test("Market: the list you are on is visible, in the chip and in the menu", async ({ page }) => {
  await page.goto("/market");
  // The list chip moved up beside Activity and Zeke (16 Dec 2026), which left
  // the row under the title to the search field. What still has to hold is
  // that the chip names the list without being opened, and that the chosen
  // row inside the menu is visibly different from its neighbours.
  const trigger = page.getByRole("button", { name: /^Which list:/ });
  await expectReadable(trigger, "Market list chip (All)");
  await expect(trigger, "the chip names the list").toHaveAttribute("aria-label", "Which list: All");

  await trigger.click();
  const menu = page.getByRole("listbox", { name: "Which list" });
  await expect(menu.getByRole("option", { selected: true }), "chosen row").toBeVisible();
  const rows = await menu.getByRole("option").evaluateAll((els) =>
    els.map((el) => ({ on: el.getAttribute("aria-selected") === "true", bg: getComputedStyle(el).backgroundColor })),
  );
  const marked = rows.filter((r) => r.on);
  expect(marked, "exactly one row is chosen").toHaveLength(1);
  expect(marked[0]!.bg, "the chosen row carries a background").not.toMatch(/transparent|rgba\(0, 0, 0, 0\)/);
  expect(
    rows.filter((r) => !r.on).map((r) => r.bg),
    "its neighbours do not",
  ).not.toContain(marked[0]!.bg);

  await menu.getByRole("option", { name: /^Stable/ }).click();
  await expect(trigger, "the chip follows the choice").toHaveAttribute("aria-label", "Which list: Stable");
  await expectReadable(trigger, "Market list chip (Stable)");
});

test("Market: the title says which market you are in, and opens the way to change it", async ({ page }) => {
  await page.goto("/market");
  // The heading IS the button, named by its own text: the page announces
  // itself as "Market", and aria-haspopup says a menu opens from it.
  const title = page.getByRole("heading", { name: "Market", exact: true }).getByRole("button");
  // The title is the page's own heading, so it sits on the page rather than in
  // a pill: what it owes the reader is contrast against the page and a target
  // big enough to hit, not a background of its own.
  await expect(title).toBeVisible();
  const box = (await title.boundingBox())!;
  // 44 CSS px, allowing for the sub-pixel the browser rounds it to: a
  // min-h-11 control measures 43.99999809 on some devices, and a test that
  // calls that a small target fails on arithmetic rather than on design.
  expect(box.height, "the title is a real target").toBeGreaterThan(43.5);
  const shades = await title.evaluate((el) => {
    let bg = getComputedStyle(el).backgroundColor;
    let n: HTMLElement | null = el as HTMLElement;
    while (n && /transparent|rgba\(0, 0, 0, 0\)/.test(bg)) {
      n = n.parentElement;
      if (n) bg = getComputedStyle(n).backgroundColor;
    }
    return { bg, fg: getComputedStyle(el).color };
  });
  expect(contrast(shades.fg, shades.bg), `title contrast ${shades.fg} on ${shades.bg}`).toBeGreaterThanOrEqual(4.5);
  await title.click();
  const menu = page.getByRole("listbox", { name: "Which market" });
  await expect(menu.getByRole("option", { name: /^Market/ })).toHaveAttribute("aria-selected", "true");
  // Perpetuals is named so the shape is honest, and cannot be picked while
  // PERPS_ENABLED is off.
  const perps = menu.getByRole("option", { name: /^Perpetuals/ });
  await expect(perps).toContainText("Coming next");
  await expect(perps).toBeDisabled();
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

test("Assets: the display-currency chip shows, and says which money you are in", async ({ page }) => {
  await signIn(page);
  await page.goto("/assets");
  // en-MY, so ringgit without anyone picking it.
  const chip = page.getByRole("button", { name: "Show amounts in - MYR" });
  await expectReadable(chip, "Assets currency chip (MYR)");
  await chip.click();
  await page.getByRole("dialog", { name: "Show amounts in" }).getByRole("radio", { name: /^USD/ }).click();
  await expectReadable(page.getByRole("button", { name: "Show amounts in - USD" }), "Assets currency chip (USD)");
});
