import type { Page } from "@playwright/test";
import { test, expect, signIn } from "./fixtures/api";
import { throwawayWallet } from "./fixtures/keys";
import { asWallet, signInWithProof } from "./fixtures/admin";
import { BLUEPRINT_PALETTES, PALETTE_LABEL, PALETTES as ALL_PALETTES, type Palette } from "@/lib/prefs";

// Profile → Theme (D56): every theme (data-palette) and System / Light / Dark
// (data-theme), both applied before first paint, saved per device and, when
// signed in, in the user's prefs.
//
// The themes come from PALETTES, never a copy: a theme added there without a
// token block, a label or a boot-script entry has to fail here, which a list
// written out by hand cannot do.
const PALETTES: readonly Palette[] = [
  ...BLUEPRINT_PALETTES,
  ...ALL_PALETTES.filter((p) => !(BLUEPRINT_PALETTES as readonly string[]).includes(p)),
];

// Records what <html> had when HTML parsing finished, i.e. before React
// hydrated. If it's already right there, the page never flashes.
async function attrsBeforeHydration(page: Page) {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const d = document.documentElement.dataset;
      (window as unknown as Record<string, unknown>).__atParse = { theme: d.theme ?? null, palette: d.palette ?? null };
    });
  });
}
const atParse = (page: Page) => page.evaluate(() => (window as unknown as { __atParse: { theme: string | null; palette: string | null } }).__atParse);

test("Light, Dark and System are saved per device with no flash on load", async ({ page }, info) => {
  // Five full page loads: give it room when the whole suite runs in parallel.
  test.slow();
  await attrsBeforeHydration(page);
  await page.goto("/me/theme");
  const group = page.getByRole("radiogroup", { name: "Appearance" });
  await expect(group.getByRole("radio", { name: /^System/ })).toHaveAttribute("aria-checked", "true");
  await expect(group.getByRole("radio", { name: /^Dark/ })).toContainText("Black");

  const other = info.project.name === "light" ? "dark" : "light";
  await group.getByRole("radio", { name: new RegExp(`^${other}`, "i") }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", other);

  await page.reload();
  expect((await atParse(page)).theme).toBe(other);
  await expect(group.getByRole("radio", { name: new RegExp(`^${other}`, "i") })).toHaveAttribute("aria-checked", "true");

  // Other screens keep it.
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", other);

  // Back to System: follows the phone again.
  await page.goto("/me/theme");
  await group.getByRole("radio", { name: /^System/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", info.project.name);
});

test("each theme applies at once and is there before first paint after a reload", async ({ page }, info) => {
  test.slow();
  await attrsBeforeHydration(page);
  await page.goto("/me/theme");
  const group = page.getByRole("radiogroup", { name: "Theme" });
  await expect(group.getByRole("radio")).toHaveText(PALETTES.map((p) => PALETTE_LABEL[p]));
  await expect(group.getByRole("radio", { name: "Clean" })).toHaveAttribute("aria-checked", "true");
  expect((await atParse(page)).palette).toBe("clean");

  const accents: string[] = [];
  for (const p of PALETTES) {
    await group.getByRole("radio", { name: PALETTE_LABEL[p] }).click();
    await expect(page.locator("html")).toHaveAttribute("data-palette", p);
    await page.reload();
    const parsed = await atParse(page);
    expect(parsed.palette).toBe(p);
    // Light or dark is untouched by the theme.
    expect(parsed.theme).toBe(info.project.name);
    await expect(group.getByRole("radio", { name: PALETTE_LABEL[p] })).toHaveAttribute("aria-checked", "true");
    accents.push(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()));
  }
  // Every theme has an accent of its own, in light and in dark.
  expect(new Set(accents).size).toBe(PALETTES.length);
});

test("Midnight paints the Home hero; other themes don't", async ({ page }) => {
  // Seed once; the init script runs again on reload.
  await page.addInitScript(() => {
    if (!localStorage.getItem("splashz-theme")) localStorage.setItem("splashz-theme", "midnight");
  });
  await page.goto("/");
  const hero = page.locator(".hero");
  await expect(hero).toBeVisible();
  expect(await hero.evaluate((el) => getComputedStyle(el).backgroundImage)).toMatch(/gradient/);
  await page.evaluate(() => localStorage.setItem("splashz-theme", "lime"));
  await page.reload();
  expect(await hero.evaluate((el) => getComputedStyle(el).backgroundImage)).toBe("none");
});

test("an unknown saved theme falls back to Clean", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("splashz-theme", "neon"));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-palette", "clean");
});

test("Home hydrates cleanly, so the theme set before paint survives React taking over", async ({ page }) => {
  // Home is prerendered at build time. A hydration mismatch (the greeting
  // once baked in the build machine's hour) makes React throw the server HTML
  // away and re-render, which strips what the boot script put on <html>.
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("splashz-theme", "midnight"));
  await page.goto("/");
  // The greeting is client-only: it shows once React has hydrated.
  await expect(page.getByText(/^Good (morning|afternoon|evening)$/)).toBeVisible();
  await expect(page.getByText("Hello", { exact: true })).toHaveCount(0);
  expect(errors.filter((e) => /hydrat|react error #4(18|23|25)/i.test(e))).toEqual([]);
  await expect(page.locator("html")).toHaveAttribute("data-palette", "midnight");
  expect(await page.locator("html").evaluate((el) => el.classList.contains("js"))).toBe(true);
  expect(await page.locator(".hero").evaluate((el) => getComputedStyle(el).backgroundImage)).toMatch(/gradient/);
});

test("/me/appearance redirects to /me/theme", async ({ page }) => {
  await page.goto("/me/appearance");
  await expect(page).toHaveURL(/\/me\/theme$/);
  await expect(page.getByRole("heading", { name: "Theme" })).toBeVisible();
});

test("signed in, the theme is saved to your prefs and follows you to a new device", async ({ page, browser, request }, info) => {
  test.slow();
  const w = throwawayWallet();
  await signInWithProof(page, w);
  await page.goto("/me/theme");
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/me/prefs") && r.request().method() === "PATCH" && r.ok());
  await page.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: "Coral" }).click();
  expect(await (await saved).json()).toMatchObject({ theme: "coral" });

  const r = await request.get("/api/me/prefs", { headers: asWallet(w) });
  expect(await r.json()).toMatchObject({ theme: "coral", appearance: "system" });

  // A fresh browser with nothing saved locally picks it up after sign-in.
  const fresh = await browser.newContext({ colorScheme: info.project.name as "light" | "dark", viewport: { width: 390, height: 844 } });
  const p2 = await fresh.newPage();
  await signInWithProof(p2, w);
  await p2.goto("/");
  await expect(p2.locator("html")).toHaveAttribute("data-palette", "coral");
  expect(await p2.evaluate(() => localStorage.getItem("splashz-theme"))).toBe("coral");
  await fresh.close();
});

test("server: prefs need a wallet proof and take only allowed values", async ({ request }) => {
  expect((await request.get("/api/me/prefs")).status()).toBe(401);
  expect((await request.patch("/api/me/prefs", { data: { theme: "lime" } })).status()).toBe(401);
  const w = throwawayWallet();
  const headers = asWallet(w);
  const fresh = await request.get("/api/me/prefs", { headers });
  expect(await fresh.json()).toMatchObject({ theme: "clean", appearance: "system", floatingZeke: false, cardColor: null, cardNftAssetId: null });
  for (const bad of [{ theme: "neon" }, { appearance: "sepia" }, { cardColor: "gold" }, { extra: 1 }, { cardNftImageUrl: "http://x.test/a.png", cardNftAssetId: "So11111111111111111111111111111111111111112" }, { cardNftAssetId: "So11111111111111111111111111111111111111112" }]) {
    expect((await request.patch("/api/me/prefs", { headers, data: bad })).status(), JSON.stringify(bad)).toBe(400);
  }
  const ok = await request.patch("/api/me/prefs", { headers, data: { theme: "midnight", appearance: "dark", cardColor: "electric" } });
  expect(await ok.json()).toMatchObject({ theme: "midnight", appearance: "dark", cardColor: "electric" });
});

test("reduced motion shows everything at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const items = page.locator("[data-rise]");
  await expect(items.first()).toHaveCSS("opacity", "1");
  await expect(items.last()).toHaveCSS("opacity", "1");
});

test("a slow phone never sees a blank screen: with no app JS, items still show", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // Hydration never happens: only the inline boot script runs.
  await page.route("**/_next/static/chunks/**", (r) => r.abort());
  await page.goto("/");
  const items = page.locator("[data-rise]");
  await expect(items.first()).toHaveCSS("opacity", "1", { timeout: 4000 });
  await expect(items.last()).toHaveCSS("opacity", "1", { timeout: 4000 });
});

test("cards are solid with no blur, on a flat page with no glow", async ({ page }) => {
  // The accent glow across the top of every screen was dropped on 15 Dec 2026:
  // the brief was a plain white page, and a tinted wash behind the balance is
  // the thing that reads as a crypto app rather than a bank. `--page-glow` is
  // still the token that would bring it back, set to `none` in every theme, so
  // the body rule below composes to nothing but the page colour.
  await page.goto("/");
  const card = page.locator(".glass").first();
  await expect(card).toBeVisible();
  await expect(card).toHaveCSS("backdrop-filter", "none");
  await expect(card).toHaveCSS("background-image", "none");
  const page_bg = await page.evaluate(() => getComputedStyle(document.body).backgroundImage);
  expect(page_bg.replace(/[\s,]/g, "")).toBe("nonenone");
  await expect(page.locator(".aurora")).toHaveCount(0);
});

// Contrast (WCAG): body text at least 4.5:1, big amounts at least 3:1, read
// from computed colours over the real background in each of the 8 looks.
for (const p of PALETTES) {
  test(`contrast holds in ${p}`, async ({ page }) => {
    await page.addInitScript((v) => localStorage.setItem("splashz-theme", v), p);
    await signIn(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator('[aria-label="RM 104.75"]')).toBeVisible();
    await page.waitForTimeout(400);
    const checks: Array<[selector: string, min: number]> = [
      [".hero header a[aria-label='Me and settings'] span.text-\\[16px\\]", 4.5], // the name
      [".hero section[aria-label='Total balance'] p.text-sub", 4.5],
      [".hero [aria-label='RM 104.75'] > span", 3],
      // The link out to Assets moved from the hero down to the heading of the
      // token list on 15 Dec 2026, so it now sits on the page, not on the
      // hero's own background. Its contrast still has to hold.
      ["main a[href='/assets']", 4.5],
      // The label is the last span in the link: pinning its font-size class
      // here meant every type tweak broke the contrast suite.
      ["nav[aria-label='Money actions'] a > span:last-child", 4.5],
      ["#recent-activity", 4.5],
      [".glass p.text-sub, .glass p.text-\\[14px\\]", 4.5],
      // The required "Price data by CoinGecko" credit at the foot of Home.
      ["main p.text-center.text-\\[12px\\]", 4.5],
    ];
    const results = await page.evaluate((list) => {
      type RGBA = [number, number, number, number];
      const parse = (c: string): RGBA => {
        const m = c.match(/rgba?\(([^)]+)\)/);
        if (!m) return [0, 0, 0, 0];
        const [r, g, b, a = "1"] = (m[1] ?? "").split(/[ ,/]+/).filter(Boolean);
        return [Number(r), Number(g), Number(b), Number(a)];
      };
      const over = (top: RGBA, under: RGBA): RGBA => {
        const a = top[3];
        return [top[0] * a + under[0] * (1 - a), top[1] * a + under[1] * (1 - a), top[2] * a + under[2] * (1 - a), 1];
      };
      // Painted background behind an element; a gradient panel (the Midnight
      // hero) counts as its darkest base colour.
      const bg = (el: Element | null): RGBA => {
        const stack: RGBA[] = [];
        for (let e = el; e; e = e.parentElement) {
          const s = getComputedStyle(e);
          if (e.classList.contains("hero") && s.backgroundImage !== "none") {
            stack.push([16, 18, 26, 1]);
            break;
          }
          const c = parse(s.backgroundColor);
          if (c[3] > 0) stack.push(c);
          if (c[3] >= 1) break;
        }
        let out: RGBA = parse(getComputedStyle(document.body).backgroundColor);
        for (let i = stack.length - 1; i >= 0; i--) out = over(stack[i]!, out);
        return out;
      };
      const lum = ([r, g, b]: RGBA) => {
        const f = (v: number) => {
          const x = v / 255;
          return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const ratio = (a: RGBA, b: RGBA) => {
        const [x = 0, y = 0] = [lum(a), lum(b)].sort((m, n) => n - m);
        return (x + 0.05) / (y + 0.05);
      };
      return list.map(([sel, min]) => {
        const el = document.querySelector(sel);
        if (!el) return { sel, found: false, ratio: 0, min };
        const back = bg(el);
        const fore = over(parse(getComputedStyle(el).color), back);
        return { sel, found: true, ratio: Math.round(ratio(fore, back) * 100) / 100, min };
      });
    }, checks);
    for (const r of results) {
      expect(r.found, `${r.sel} is on the page`).toBe(true);
      expect(r.ratio, `${r.sel} contrast`).toBeGreaterThanOrEqual(r.min);
    }
    // The primary button's own text on its own colour.
    const btn = await page.evaluate(() => {
      const probe = document.createElement("button");
      probe.className = "btn-primary";
      probe.textContent = "Pay";
      document.body.append(probe);
      const s = getComputedStyle(probe);
      const out = { color: s.color, bg: s.backgroundColor };
      probe.remove();
      return out;
    });
    const toRgb = (c: string) => (c.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number);
    const L = (c: number[]) => c.map((v) => v / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
    const [hi = 0, lo = 0] = [L(toRgb(btn.color)), L(toRgb(btn.bg))].sort((a, b) => b - a);
    expect((hi + 0.05) / (lo + 0.05), "primary button text").toBeGreaterThanOrEqual(4.5);
  });
}

// Welcome's words on its coloured panel, in every theme.
//
// This replaces a check on `.stage`, the night-teal panel Welcome used to
// open with: the mark was an SVG whose group carried a `fill`, and a mark
// that pinned the PAGE's `var(--text)` drew a near-black Z on that panel in
// light theme while looking perfect in dark. Welcome was rebuilt as one
// panel at every width (`186a8c1`), the mark became a flat image, and the
// `.stage` the check looked for stopped existing - so it had been failing
// on main for all eight themes in both modes, which is the whole of that
// job's red.
//
// The fault it guarded is still live, because the panel is still coloured
// in BOTH modes while the rest of the page flips: a colour picked by eye in
// dark can fail in light and nothing else here would say so. So read what
// is actually rendered - every piece of text on the panel, against the
// panel's own background - and hold each to the threshold for its size.
for (const p of PALETTES) {
  test(`Sign in's words stay legible in ${p}`, async ({ page }) => {
    await page.addInitScript((v) => localStorage.setItem("splashz-theme", v), p);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/sign-in");
    // Welcome renders the panel twice - one for phones, one from lg up - and
    // the copy inside it twice with it, so waiting on any of that text matches
    // several elements. Wait for the one panel that is actually laid out,
    // which is the one the measurement below reads.
    await page.waitForFunction(() =>
      [...document.querySelectorAll('[style*="welcome-panel"]')].some((el) => el.getBoundingClientRect().height > 0),
    );

    const read = await page.evaluate(() => {
      // The panel is the element whose inline style paints it with the token.
      // Welcome renders two - one for phones, one from lg up - and only one of
      // them is laid out, so take the one with a box.
      const panels = [...document.querySelectorAll<HTMLElement>('[style*="welcome-panel"]')];
      const panel = panels.find((el) => el.getBoundingClientRect().height > 0);
      if (!panel) return null;

      const rgb = (c: string): number[] => (c.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number);
      const lum = (c: number[]) =>
        c.map((v) => v / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
          .reduce((s, x, i) => s + x * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
      const ratio = (a: number[], b: number[]) => {
        const [hi = 0, lo = 0] = [lum(a), lum(b)].sort((m, n) => n - m);
        return (hi + 0.05) / (lo + 0.05);
      };

      const back = rgb(getComputedStyle(panel).backgroundColor);
      // Only elements holding text of their own: a wrapper's colour is the
      // colour of whatever it happens to contain, and would be counted twice.
      const owns = (el: Element) =>
        [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim().length > 1);

      return [...panel.querySelectorAll<HTMLElement>("p, span, h1, h2, a, strong")]
        .filter((el) => owns(el) && el.getBoundingClientRect().height > 0)
        .map((el) => {
          const cs = getComputedStyle(el);
          // Not parseFloat: the project reserves it for money, and a computed
          // font size is always "<n>px" anyway.
          const size = Number(cs.fontSize.replace("px", ""));
          const weight = Number(cs.fontWeight) || 400;
          // WCAG's "large text": 24px, or 18.66px when bold.
          const large = size >= 24 || (size >= 18.66 && weight >= 700);
          return {
            text: (el.textContent ?? "").trim().slice(0, 24),
            size: Math.round(size),
            min: large ? 3 : 4.5,
            ratio: Math.round(ratio(rgb(cs.color), back) * 100) / 100,
          };
        });
    });

    expect(read, "Welcome draws its coloured panel").not.toBeNull();
    expect(read!.length, "the panel carries the pitch").toBeGreaterThanOrEqual(3);
    for (const t of read!) {
      expect(t.ratio, `${t.size}px "${t.text}" on the panel`).toBeGreaterThanOrEqual(t.min);
    }
  });
}
