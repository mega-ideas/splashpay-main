import { describe, expect, it } from "vitest";
import {
  adminSort,
  allowedActions,
  applicationSchema,
  firstProblem,
  nextStatus,
  slugifyShopName,
  uniqueSlug,
  type ApplicationInput,
} from "@/lib/shop-applications";
import { shopSlugSchema } from "@/lib/shops";

const WALLET = "CJgNr76mw4yX4ED6LabDQjKdn64x7d4ySzVDLUgdCX7T";

const good = (over: Partial<ApplicationInput> = {}): ApplicationInput => ({
  name: "Kedai Kopi Ah Seng",
  category: "cafe",
  city: "SS2, Petaling Jaya",
  ssmNo: "",
  settlementWallet: WALLET,
  menu: [
    { name: "Kopi O", description: "Black coffee", priceMyrSen: 350 },
    { name: "Roti bakar", priceMyrSen: 550 },
  ],
  ...over,
});

describe("applicationSchema", () => {
  it("accepts a normal application; an empty SSM number becomes null", () => {
    const a = applicationSchema.parse(good());
    expect(a.ssmNo).toBeNull();
    expect(a.menu[1]).toEqual({ name: "Roti bakar", description: "", priceMyrSen: 550 });
  });

  it("keeps a 12-digit SSM number, ignoring spaces and dashes", () => {
    expect(applicationSchema.parse(good({ ssmNo: "2024-0101 2345" })).ssmNo).toBe("202401012345");
    expect(applicationSchema.parse(good({ ssmNo: null })).ssmNo).toBeNull();
  });

  it("refuses an SSM number that isn't 12 digits", () => {
    const r = applicationSchema.safeParse(good({ ssmNo: "12345" }));
    expect(r.success).toBe(false);
    if (!r.success) expect(firstProblem(r.error)).toBe("SSM registration numbers are 12 digits.");
  });

  it("prices are whole sen, at least 1 and at most RM 200", () => {
    expect(applicationSchema.safeParse(good({ menu: [{ name: "Kopi", priceMyrSen: 3.5 }] })).success).toBe(false);
    expect(applicationSchema.safeParse(good({ menu: [{ name: "Kopi", priceMyrSen: 0 }] })).success).toBe(false);
    expect(applicationSchema.safeParse(good({ menu: [{ name: "Kopi", priceMyrSen: 20_001 }] })).success).toBe(false);
    expect(applicationSchema.safeParse(good({ menu: [{ name: "Kopi", priceMyrSen: 20_000 }] })).success).toBe(true);
  });

  it("needs at least one item and no item twice", () => {
    const empty = applicationSchema.safeParse(good({ menu: [] }));
    expect(empty.success).toBe(false);
    if (!empty.success) expect(firstProblem(empty.error)).toBe("Add at least one item to your menu.");
    const twice = applicationSchema.safeParse(good({ menu: [{ name: "Kopi", priceMyrSen: 1 }, { name: "kopi", priceMyrSen: 2 }] }));
    expect(twice.success).toBe(false);
    if (!twice.success) expect(firstProblem(twice.error)).toBe('Menu item 2: "kopi" is on the menu twice.');
  });

  it("refuses markup, unknown fields, unknown types and non-addresses", () => {
    expect(applicationSchema.safeParse(good({ name: "<script>x</script>" })).success).toBe(false);
    expect(applicationSchema.safeParse({ ...good(), kycDoc: "x" }).success).toBe(false);
    expect(applicationSchema.safeParse(good({ category: "bank" as never })).success).toBe(false);
    expect(applicationSchema.safeParse(good({ settlementWallet: "not-an-address" })).success).toBe(false);
  });

  it("allows names with accents and everyday punctuation", () => {
    expect(applicationSchema.safeParse(good({ name: "Café Mélange & Co." })).success).toBe(true);
  });
});

describe("slugs", () => {
  it("makes a short, valid slug from a name", () => {
    expect(slugifyShopName("Kedai Kopi Ah Seng")).toBe("kedai-kopi-ah-seng");
    expect(slugifyShopName("Café Mélange & Co.")).toBe("cafe-melange-and-co");
    expect(slugifyShopName("   ")).toBe("shop");
    expect(slugifyShopName("日本料理")).toBe("shop");
    const long = slugifyShopName("The Very Long Name Of A Restaurant In Kuala Lumpur");
    expect(long.length).toBeLessThanOrEqual(32);
    expect(shopSlugSchema.safeParse(long).success).toBe(true);
  });

  it("finds the next free slug and stays within 32 characters", () => {
    expect(uniqueSlug("kopi", new Set())).toBe("kopi");
    expect(uniqueSlug("kopi", new Set(["kopi", "kopi-2"]))).toBe("kopi-3");
    const base = "a".repeat(32);
    const s = uniqueSlug(base, new Set([base]));
    expect(s).toBe(`${"a".repeat(30)}-2`);
    expect(new TextEncoder().encode(s).length).toBeLessThanOrEqual(32);
  });
});

describe("review", () => {
  it("each status allows only its actions", () => {
    expect(allowedActions("pending")).toEqual(["approve", "delete"]);
    expect(allowedActions("approved")).toEqual(["golive"]);
    expect(allowedActions("live")).toEqual(["pause"]);
  });

  it("moves pending → approved → live, and pause goes back to approved", () => {
    expect(nextStatus("pending", "approve")).toBe("approved");
    expect(nextStatus("approved", "golive")).toBe("live");
    expect(nextStatus("live", "pause")).toBe("approved");
    expect(() => nextStatus("pending", "golive")).toThrow();
    expect(() => nextStatus("live", "approve")).toThrow();
  });

  it("lists applications first, then approved, then live, by name", () => {
    const rows = [
      { status: "live", name: "B" },
      { status: "pending", name: "Z" },
      { status: "approved", name: "A" },
      { status: "pending", name: "C" },
    ];
    expect(adminSort(rows).map((r) => `${r.status}:${r.name}`)).toEqual(["pending:C", "pending:Z", "approved:A", "live:B"]);
  });
});
