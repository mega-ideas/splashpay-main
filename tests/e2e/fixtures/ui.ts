import type { Locator, Page } from "@playwright/test";

/** A big amount by its accessible value, e.g. "RM 9.00" (the digits may still be counting up). */
export const amount = (scope: Page | Locator, label: string) => scope.locator(`[aria-label="${label}"]`).first();

/** The open bottom sheet (approve sheet and friends). */
export const sheet = (page: Page, name?: string | RegExp) => page.getByRole("dialog", name ? { name } : undefined);
