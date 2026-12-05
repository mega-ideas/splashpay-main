import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  EXAMPLE_SETTLEMENT_WALLET,
  categoryLabel,
  escapeLike,
  filterShops,
  isListed,
  menuItemId,
  parseNear,
  presentCategories,
  setupNav,
  shopCountLine,
  shopFileSchema,
  shopIdFor,
  shopSubtitle,
  tableLink,
  takesOrders,
  type ShopListItem,
} from "@/lib/shops";
import { classifyScan } from "@/lib/qr";

const kopi: ShopListItem = {
  slug: "kopi-corner",
  name: "Kopi Corner",
  category: "cafe",
  city: "SS2, Petaling Jaya",
  isDemo: true,
  takesOrders: true,
  foods: ["Kopi O", "Roti bakar kaya"],
};
const nasi: ShopListItem = { slug: "nasi-hijau", name: "Nasi Hijau", category: "restaurant", city: "Bangsar, Kuala Lumpur", isDemo: false, takesOrders: false, foods: [] };

const validFile = () => ({
  slug: "kopi-contoh",
  name: "Kopi Contoh",
  category: "cafe",
  city: "Bangsar, Kuala Lumpur",
  settlementWallet: "GJfHjE4qit2XcXzza8AUsmPS6n7bhW6H2MSsBW8T2cEj",
  menu: [{ name: "Kopi C", priceMyrSen: 380 }],
});

describe("who is listed", () => {
  it("lists only shops that joined: approved or live", () => {
    expect(isListed("live")).toBe(true);
    expect(isListed("approved")).toBe(true);
    expect(isListed("pending")).toBe(false);
    expect(isListed("")).toBe(false);
  });

  it("takes orders only when live with a wallet", () => {
    expect(takesOrders({ status: "live", walletAddress: "x" })).toBe(true);
    expect(takesOrders({ status: "live", walletAddress: "" })).toBe(false);
    expect(takesOrders({ status: "approved", walletAddress: "x" })).toBe(false);
  });
});

describe("near", () => {
  const p = (q: string) => parseNear(new URLSearchParams(q));

  it("is optional", () => {
    expect(p("")).toBeNull();
    expect(p("near=")).toBeNull();
    expect(p("near=%20%20")).toBeNull();
  });

  it("accepts town and area names, trimmed", () => {
    expect(p("near=Petaling%20Jaya")).toBe("Petaling Jaya");
    expect(p("near=%20SS2,%20PJ%20")).toBe("SS2, PJ");
    expect(p("near=Kota%20Bharu")).toBe("Kota Bharu");
  });

  it("rejects markup, wildcards and very long input", () => {
    expect(() => p("near=%3Cscript%3E")).toThrow();
    expect(() => p("near=%25")).toThrow();
    expect(() => p(`near=${"a".repeat(61)}`)).toThrow();
  });

  it("escapes LIKE wildcards", () => {
    expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
    expect(escapeLike("Petaling Jaya")).toBe("Petaling Jaya");
  });
});

describe("copy", () => {
  it("states the true count", () => {
    expect(shopCountLine(0, null)).toBe("0 shops accept Splash Pay");
    expect(shopCountLine(1, null)).toBe("1 shop accepts Splash Pay");
    expect(shopCountLine(12, "Petaling Jaya")).toBe("12 shops accept Splash Pay in Petaling Jaya");
  });

  it("labels categories", () => {
    expect(categoryLabel("cafe")).toBe("Café");
    expect(categoryLabel("cafe", true)).toBe("Cafés");
    expect(categoryLabel("restaurant", true)).toBe("Restaurants");
    expect(categoryLabel("unknown")).toBe("Shop");
    expect(shopSubtitle(kopi)).toBe("Café · SS2, Petaling Jaya");
    expect(shopSubtitle({ category: "bakery", city: null })).toBe("Bakery");
  });
});

describe("search and filters", () => {
  const list = [kopi, nasi];

  it("finds a shop by name, town, kind or food, any case", () => {
    expect(filterShops(list, { query: "corner" })).toEqual([kopi]);
    expect(filterShops(list, { query: "bangsar" })).toEqual([nasi]);
    expect(filterShops(list, { query: "Restaurant" })).toEqual([nasi]);
    expect(filterShops(list, { query: "KAYA" })).toEqual([kopi]);
    expect(filterShops(list, { query: "  " })).toEqual(list);
    expect(filterShops(list, { query: "durian" })).toEqual([]);
  });

  it("filters by category, combined with search", () => {
    expect(filterShops(list, { category: "cafe" })).toEqual([kopi]);
    expect(filterShops(list, { category: null })).toEqual(list);
    expect(filterShops(list, { category: "cafe", query: "nasi" })).toEqual([]);
  });

  it("offers only categories that exist, in a stable order", () => {
    expect(presentCategories([nasi, kopi])).toEqual(["cafe", "restaurant"]);
    expect(presentCategories([{ ...kopi, category: "hawker" }, nasi])).toEqual(["restaurant", "hawker"]);
    expect(presentCategories([])).toEqual([]);
  });
});

describe("table links", () => {
  it("builds the menu link that Scan understands", () => {
    const link = tableLink("https://pay.example.test/", "kopi-corner", 7);
    expect(link).toBe("https://pay.example.test/m/kopi-corner/t/7");
    expect(classifyScan(link)).toEqual({ kind: "menu", path: "/m/kopi-corner/t/7" });
  });
});

describe("owner set-up walk-through", () => {
  it("walks start → details → verify → menu-photo → tables → ready, and back out to /business", () => {
    expect(setupNav("start")).toMatchObject({ back: "/business", next: "/business/shop/details", step: null, title: "Set up your shop" });
    expect(setupNav("details")).toMatchObject({ back: "/business/shop/start", next: "/business/shop/verify", step: 1 });
    expect(setupNav("verify")).toMatchObject({ back: "/business/shop/details", next: "/business/shop/menu-photo", step: 2 });
    expect(setupNav("menu-photo")).toMatchObject({ back: "/business/shop/verify", next: "/business/shop/tables", step: 3 });
    expect(setupNav("tables")).toMatchObject({ back: "/business/shop/menu-photo", next: "/business/shop/ready", step: 4 });
    expect(setupNav("ready")).toMatchObject({ back: "/business/shop/tables", next: "/business", step: null });
  });
});

describe("admin shop file", () => {
  it("accepts a minimal shop and fills defaults", () => {
    const s = shopFileSchema.parse(validFile());
    expect(s.isDemo).toBe(false);
    expect(s.menu[0]).toEqual({ name: "Kopi C", description: "", priceMyrSen: 380, icon: "food", active: true });
  });

  it("takes prices only as whole sen", () => {
    const bad = (priceMyrSen: unknown) => shopFileSchema.safeParse({ ...validFile(), menu: [{ name: "Kopi C", priceMyrSen }] }).success;
    expect(bad(3.5)).toBe(false);
    expect(bad("350")).toBe(false);
    expect(bad(0)).toBe(false);
    expect(bad(-100)).toBe(false);
    expect(bad(20_001)).toBe(false);
    expect(bad(20_000)).toBe(true);
  });

  it("takes a public address as the wallet, never anything else", () => {
    const wallet = (settlementWallet: string) => shopFileSchema.safeParse({ ...validFile(), settlementWallet }).success;
    expect(wallet("not-an-address")).toBe(false);
    expect(wallet("")).toBe(false);
    // A 64-byte secret key in base58 is far too long to pass as an address.
    expect(wallet("5".repeat(88))).toBe(false);
  });

  it("rejects unknown fields, bad slugs and duplicate items", () => {
    expect(shopFileSchema.safeParse({ ...validFile(), secretKey: "x" }).success).toBe(false);
    expect(shopFileSchema.safeParse({ ...validFile(), slug: "Kopi Corner" }).success).toBe(false);
    expect(shopFileSchema.safeParse({ ...validFile(), slug: "-kopi" }).success).toBe(false);
    expect(shopFileSchema.safeParse({ ...validFile(), category: "bar" }).success).toBe(false);
    expect(shopFileSchema.safeParse({ ...validFile(), ssmNo: "12345" }).success).toBe(false);
    expect(shopFileSchema.safeParse({ ...validFile(), menu: [] }).success).toBe(false);
    const dup = shopFileSchema.safeParse({ ...validFile(), menu: [{ name: "Kopi C", priceMyrSen: 380 }, { name: "kopi c", priceMyrSen: 400 }] });
    expect(dup.success).toBe(false);
  });

  it("the example file is valid and fictional, with the placeholder wallet the script refuses", () => {
    const example = shopFileSchema.parse(JSON.parse(readFileSync("scripts/shop.example.json", "utf8")));
    expect(example.name).toMatch(/example/i);
    expect(example.settlementWallet).toBe(EXAMPLE_SETTLEMENT_WALLET);
    for (const m of example.menu) expect(Number.isInteger(m.priceMyrSen)).toBe(true);
  });

  it("makes stable ids like the seeded demo shop", () => {
    expect(shopIdFor("kopi-contoh")).toBe("shop_kopi_contoh");
    expect(menuItemId("shop_kopi_contoh", 0)).toBe("shop_kopi_contoh_item_1");
  });
});
