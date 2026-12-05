import { test, expect } from "./fixtures/api";

// Splash for business and the owner set-up walk-through (spec: P2, design
// only). The screens collect and send nothing; every one says so.

const BANNER = "Coming soon: for now Splash adds shops for you";

const WALK = [
  { path: "/business/shop/start", title: "Set up your shop", next: "Start", step: null },
  { path: "/business/shop/details", title: "Shop details", next: "Continue to verification", step: "Step 1 of 4" },
  { path: "/business/shop/verify", title: "Verify your business", next: "Build your menu", step: "Step 2 of 4" },
  { path: "/business/shop/menu-photo", title: "Menu from a photo", next: "Table QR codes", step: "Step 3 of 4" },
  { path: "/business/shop/tables", title: "Table QR codes", next: "Finish", step: "Step 4 of 4" },
  { path: "/business/shop/ready", title: "Your shop is ready", next: "Done", step: null },
] as const;

test("Splash for business: shop set-up, B2B link-out, Treasury coming soon", async ({ page }) => {
  await page.goto("/business");
  await expect(page.getByRole("heading", { name: "Splash for business", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Get paid as a shop" })).toBeVisible();
  await expect(page.getByRole("note").filter({ hasText: BANNER })).toBeVisible();

  await expect(page.getByRole("heading", { name: "Splash B2B" })).toBeVisible();
  const open = page.getByRole("link", { name: "Open desktop" });
  await expect(open).toHaveAttribute("href", "https://splashz.xyz");
  await expect(open).toHaveAttribute("target", "_blank");
  await expect(page.getByRole("link", { name: "Email link" })).toHaveAttribute("href", /^mailto:\?subject=Splash%20B2B/);

  await expect(page.getByRole("heading", { name: "Splashz Treasury by Move Labs" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Verify business" })).toBeDisabled();

  await page.getByRole("link", { name: "See how set-up works" }).click();
  await expect(page).toHaveURL(/\/business\/shop\/start$/);
});

test("owner set-up walks forward with Next and back with Back, sending nothing", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET") sent.push(`${r.method()} ${r.url()}`);
  });

  await page.goto(WALK[0].path);
  for (const [i, s] of WALK.entries()) {
    await expect(page).toHaveURL(new RegExp(`${s.path}$`));
    await expect(page.getByRole("heading", { name: s.title, level: 1 })).toBeVisible();
    await expect(page.getByRole("note").filter({ hasText: BANNER })).toBeVisible();
    if (s.step) await expect(page.getByText(s.step, { exact: true })).toBeVisible();
    // No forms anywhere: nothing can be submitted.
    await expect(page.locator("form")).toHaveCount(0);
    const nav = page.getByRole("navigation", { name: "Set-up steps" });
    await nav.getByRole("link", { name: s.next, exact: true }).click();
    if (i === WALK.length - 1) await expect(page).toHaveURL(/\/business$/);
  }

  // And back again from the end.
  await page.goto("/business/shop/ready");
  for (const s of [...WALK].reverse().slice(1)) {
    await page.getByRole("navigation", { name: "Set-up steps" }).getByRole("link", { name: "Back", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${s.path}$`));
  }
  await page.getByRole("navigation", { name: "Set-up steps" }).getByRole("link", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/business$/);

  expect(sent).toEqual([]);
});

test("details: every field is disabled, no ID or documents are taken", async ({ page }) => {
  await page.goto("/business/shop/details");
  for (const name of ["Shop name", "Address", "SSM registration number"]) {
    await expect(page.getByRole("textbox", { name })).toBeDisabled();
  }
  for (const r of await page.getByRole("radiogroup", { name: "Type" }).getByRole("radio").all()) await expect(r).toBeDisabled();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await expect(page.getByText("Business bank account")).toBeVisible();

  await page.goto("/business/shop/verify");
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await expect(page.getByText("Nothing is uploaded on this screen.", { exact: false })).toBeVisible();
});

test("menu from a photo: the camera is off; the example is the labelled demo menu", async ({ page }) => {
  await page.goto("/business/shop/menu-photo");
  await expect(page.getByRole("button", { name: "Take a photo" })).toBeDisabled();
  await expect(page.getByText("Example: the menu of Demo shop by Move Labs")).toBeVisible();
  const example = page.getByRole("list", { name: "Example menu" });
  await expect(example.getByRole("listitem")).toHaveCount(5);
  await expect(example.getByRole("listitem").first()).toContainText("RM 3.50");
});

test("table QR codes are the demo shop's real table links", async ({ page, baseURL }) => {
  await page.goto("/business/shop/tables");
  const codes = page.getByRole("list", { name: "Table QR codes" });
  await expect(codes.getByRole("listitem")).toHaveCount(8);
  const first = codes.getByRole("img", { name: "QR code for table 1" });
  await expect(first).toHaveAttribute("data-href", `${baseURL}/m/kopi-corner/t/1`);
  await expect(first.locator("svg")).toBeVisible();

  await page.getByRole("button", { name: "One table more" }).click();
  await expect(codes.getByRole("listitem")).toHaveCount(9);
  await expect(codes.getByRole("img", { name: "QR code for table 9" }).locator("svg")).toBeVisible();
  await page.getByRole("button", { name: "One table fewer" }).click();
  await page.getByRole("button", { name: "One table fewer" }).click();
  await expect(codes.getByRole("listitem")).toHaveCount(7);
  await expect(page.getByRole("button", { name: "Download 8 codes to print" })).toBeDisabled();
});
