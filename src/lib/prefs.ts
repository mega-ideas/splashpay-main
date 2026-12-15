import { DEFAULT_DISPLAY_CURRENCY, isDisplayCurrency, type DisplayCurrency } from "@/lib/currency";

// The user's look and card design (D56-D58), shared by the server route and
// the client. Nothing here is money.

export const PALETTES = ["clean", "lime", "midnight", "coral", "blueprint", "jade", "afterhours", "playground"] as const;

/**
 * The four looks from the Splashz Blueprint delivery (D59). They sit beside
 * the original four rather than replacing them: nobody's saved theme moves
 * under them, and `theme` is a plain text column, so adding names needs no
 * migration. Renaming the originals is a separate decision.
 */
export const BLUEPRINT_PALETTES = ["blueprint", "jade", "afterhours", "playground"] as const;
export type Palette = (typeof PALETTES)[number];

export const APPEARANCES = ["system", "light", "dark"] as const;
export type Appearance = (typeof APPEARANCES)[number];

export const CARD_COLORS = ["clean", "electric", "lime", "midnight", "coral"] as const;
export type CardColor = (typeof CARD_COLORS)[number];

/** localStorage key the boot script reads before paint. */
export const PALETTE_KEY = "splashz-theme";
/** localStorage key for the chosen card colour, read before paint like the theme. */
export const CARD_KEY = "splashz-card";
export const DEFAULT_PALETTE: Palette = "clean";

export const isPalette = (v: unknown): v is Palette => typeof v === "string" && (PALETTES as readonly string[]).includes(v);
export const isAppearance = (v: unknown): v is Appearance => typeof v === "string" && (APPEARANCES as readonly string[]).includes(v);
export const isCardColor = (v: unknown): v is CardColor => typeof v === "string" && (CARD_COLORS as readonly string[]).includes(v);

export interface Prefs {
  theme: Palette;
  appearance: Appearance;
  floatingZeke: boolean;
  cardColor: CardColor | null;
  cardNftAssetId: string | null;
  cardNftImageUrl: string | null;
  cardNftCheckedAt: string | null;
  cardWaitlistAt: string | null;
  /**
   * What money amounts are shown in. Null means the user has never picked, so
   * the browser's locale decides on the client (D-Part1, 16 Dec 2026).
   */
  displayCurrency: DisplayCurrency | null;
}

export const DEFAULT_PREFS: Prefs = {
  theme: "clean",
  appearance: "system",
  floatingZeke: false,
  cardColor: null,
  cardNftAssetId: null,
  cardNftImageUrl: null,
  cardNftCheckedAt: null,
  cardWaitlistAt: null,
  displayCurrency: null,
};

/** Names shown in Profile → Theme. Never another brand's name. */
export const PALETTE_LABEL: Record<Palette, string> = {
  clean: "Clean",
  lime: "Lime",
  midnight: "Midnight",
  coral: "Coral",
  blueprint: "Blueprint",
  jade: "Jade Transit",
  afterhours: "After Hours",
  playground: "Playground",
};

/** Swatch colours for the theme list: page colour and accent dot. */
export const PALETTE_SWATCH: Record<Palette, { page: string; accent: string }> = {
  clean: { page: "#F3F4F7", accent: "#2463EB" },
  lime: { page: "#EFF3EA", accent: "#C6F36A" },
  midnight: { page: "#10121A", accent: "#5B5BF7" },
  coral: { page: "#F6F3F1", accent: "#FF5A4E" },
  blueprint: { page: "#F4F3EE", accent: "#245BFA" },
  jade: { page: "#F4F6EF", accent: "#007F67" },
  afterhours: { page: "#F1F2EB", accent: "#D8F744" },
  playground: { page: "#F9F6FF", accent: "#7756DE" },
};

/**
 * Hosts a card NFT image may load from: Helius's DAS image CDN (`cdn_uri`,
 * checked in Helius's DAS docs 7 Dec 2026). The card never loads an image
 * from a host the NFT's creator picked.
 */
export const CARD_NFT_IMAGE_HOSTS: ReadonlySet<string> = new Set(["cdn.helius-rpc.com"]);

/**
 * A card image URL we'll render: https only, on the DAS CDN, no port or
 * credentials. Anything else is dropped.
 */
export function isSafeImageUrl(v: unknown): v is string {
  if (typeof v !== "string" || v.length > 2048) return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password && !u.port && CARD_NFT_IMAGE_HOSTS.has(u.hostname);
  } catch {
    return false;
  }
}

/**
 * The currency to actually render in: what the user chose, else what their
 * browser says, else dollars. Kept here so the server route, the picker and
 * every screen agree on the order of those three.
 */
export function resolveCurrency(
  chosen: DisplayCurrency | null | undefined,
  fromBrowser: DisplayCurrency | null | undefined,
): DisplayCurrency {
  if (isDisplayCurrency(chosen)) return chosen;
  if (isDisplayCurrency(fromBrowser)) return fromBrowser;
  return DEFAULT_DISPLAY_CURRENCY;
}
