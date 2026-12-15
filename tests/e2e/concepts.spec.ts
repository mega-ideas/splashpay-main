import { test, expect } from "./fixtures/api";
import { CONCEPT_IDS, concept } from "@/lib/concepts";

// Design-only screens (src/lib/concepts.ts). CONCEPTS_ENABLED is off in the
// e2e build, which is how it ships, so the thing to prove is that none of
// them exists: off means no route and no tile, not a "Coming soon" page
// someone can wander into.
//
// Split the table used to be on this list. It was built on 15 Dec 2026 (D53)
// and left the registry, so /split is a real screen now and is covered by
// split.spec.ts instead.
//
// The list comes from the registry, never a copy of it: a concept added there
// without its route file, or a route left reachable, has to fail here.

const CONCEPTS = CONCEPT_IDS.map((id) => ({ id, ...concept(id) }));

test.beforeEach(({}, info) =>
  test.skip(info.project.name !== "light", "routing and nav are the same in both themes"));

test("the registry is not empty, so the loops below actually assert something", () => {
  // Seven since Split the table was built and left the registry.
  expect(CONCEPTS.length).toBeGreaterThanOrEqual(7);
});

for (const c of CONCEPTS) {
  test(`${c.route} is a 404 while ${c.flag} is off`, async ({ page }) => {
    const res = await page.goto(c.route);
    expect(res?.status(), c.id).toBe(404);
  });
}

test("More lists no concept tile, and never links to one", async ({ page }) => {
  await page.goto("/more");
  await expect(page.getByRole("heading", { name: "Concepts" })).toHaveCount(0);
  for (const c of CONCEPTS) {
    await expect(page.locator(`a[href="${c.route}"]`), c.id).toHaveCount(0);
  }
});

test("More links to Markets, which is real and opens", async ({ page }) => {
  await page.goto("/more");
  const market = page.getByRole("link", { name: "Markets", exact: true });
  await expect(market).toBeVisible();
  await market.click();
  await expect(page).toHaveURL(/\/market$/);
  // The bottom nav is links with aria-current, not a tablist, and Markets is
  // the name it gives this screen.
  // The nav's own label for this screen is "Market"; "Markets" is what More
  // calls the link that leads here.
  await expect(page.getByRole("link", { name: "Market", exact: true }).first()).toHaveAttribute("aria-current", "page");
});

test("Trade offers no concept door while the flag is off", async ({ page }) => {
  // /etfs and /spot both point back at /trade, so Trade is the one place that
  // could link to them. Off, it must not - or the back arrow's origin 404s.
  await page.goto("/trade");
  await expect(page.locator('a[href="/etfs"]')).toHaveCount(0);
  await expect(page.locator('a[href="/spot"]')).toHaveCount(0);
});

test("the Card screen offers no details link while the concept is off", async ({ page }) => {
  await page.goto("/card");
  await expect(page.locator('a[href="/card/details"]')).toHaveCount(0);
});
