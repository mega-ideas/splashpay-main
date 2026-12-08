import { isListed } from "@/lib/shops";

/**
 * Whether a shop's table QR opens its menu (/m/<shop>/t/<table> and
 * /api/shops/<slug>). Only listed shops (approved or live), never pending or
 * rejected ones. The demo shop also opens while pending (no DEMO_SHOP_WALLET
 * yet), and its menu says it isn't taking payments.
 */
export function opensMenu(shop: { status: string; isDemo: boolean }): boolean {
  return isListed(shop.status) || (shop.isDemo && shop.status === "pending");
}
