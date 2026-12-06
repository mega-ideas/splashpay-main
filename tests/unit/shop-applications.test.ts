import { describe, expect, it } from "vitest";
import {
  MAX_REJECT_REASON,
  REVIEW_CHIP,
  adminSort,
  allowedActions,
  applicationSchema,
  checkMenuItem,
  firstProblem,
  nextStatus,
  ownerCanEdit,
  rejectReasonSchema,
  slugifyShopName,
  statusAfterOwnerSave,
  uniqueSlug,
  type ApplicationInput,
} from "@/lib/shop-applications";
import { SPLASH_FEE_BPS, clampTables, isListed, shopPageLink, shopSlugSchema, takeawayLink, takesOrders } from "@/lib/shops";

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
    expect(a.menu?.[1]).toEqual({ name: "Roti bakar", description: "", priceMyrSen: 550, category: "" });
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

  it("step 1 sends details without a menu; the saved menu is then kept", () => {
    const { menu: _menu, ...details } = good();
    const a = applicationSchema.parse(details);
    expect(a.menu).toBeUndefined();
    expect(a.name).toBe("Kedai Kopi Ah Seng");
  });

  it("menu items take an optional category of up to 24 characters", () => {
    const a = applicationSchema.parse(good({ menu: [{ name: "Kopi O", priceMyrSen: 350, category: "  Drinks " }] }));
    expect(a.menu?.[0]?.category).toBe("Drinks");
    expect(applicationSchema.safeParse(good({ menu: [{ name: "Kopi", priceMyrSen: 1, category: "x".repeat(25) }] })).success).toBe(false);
    expect(applicationSchema.safeParse(good({ menu: [{ name: "Kopi", priceMyrSen: 1, category: "<b>" }] })).success).toBe(false);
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

describe("menu items in the owner's editor", () => {
  const menu = [{ name: "Kopi O" }, { name: "Teh tarik" }];

  it("turns ringgit into whole sen and keeps the category", () => {
    const r = checkMenuItem({ name: " Roti bakar ", description: "", price: "5.5", category: "Toast" }, menu);
    expect(r).toEqual({ ok: true, item: { name: "Roti bakar", description: "", priceMyrSen: 550, category: "Toast" } });
  });

  it("refuses a bad price, no name, or a name twice", () => {
    expect(checkMenuItem({ name: "Kuih", description: "", price: "abc", category: "" }, menu)).toEqual({ ok: false, problem: "Type the price in ringgit, e.g. 3.50." });
    expect(checkMenuItem({ name: " ", description: "", price: "2", category: "" }, menu)).toEqual({ ok: false, problem: "Give the item a name." });
    expect(checkMenuItem({ name: "kopi o", description: "", price: "2", category: "" }, menu)).toEqual({ ok: false, problem: '"kopi o" is on the menu already.' });
    expect(checkMenuItem({ name: "Kuih", description: "", price: "0", category: "" }, menu).ok).toBe(false);
    expect(checkMenuItem({ name: "Kuih", description: "", price: "1", category: "x".repeat(25) }, menu).ok).toBe(false);
  });

  it("an item changed in place doesn't clash with itself, but does with the others", () => {
    expect(checkMenuItem({ name: "Kopi O", description: "", price: "4.00", category: "Drinks" }, menu, 0)).toMatchObject({ ok: true, item: { priceMyrSen: 400 } });
    expect(checkMenuItem({ name: "Teh Tarik", description: "", price: "4.00", category: "" }, menu, 0).ok).toBe(false);
  });
});

describe("review", () => {
  it("each status allows only its actions", () => {
    expect(allowedActions("pending")).toEqual(["approve", "reject", "delete"]);
    expect(allowedActions("approved")).toEqual(["golive"]);
    expect(allowedActions("live")).toEqual(["pause"]);
    expect(allowedActions("rejected")).toEqual(["delete"]);
  });

  it("moves pending → approved → live, and pause goes back to approved", () => {
    expect(nextStatus("pending", "approve")).toBe("approved");
    expect(nextStatus("approved", "golive")).toBe("live");
    expect(nextStatus("live", "pause")).toBe("approved");
    expect(() => nextStatus("pending", "golive")).toThrow();
    expect(() => nextStatus("live", "approve")).toThrow();
  });

  it("only a pending application can be rejected", () => {
    expect(nextStatus("pending", "reject")).toBe("rejected");
    expect(() => nextStatus("approved", "reject")).toThrow();
    expect(() => nextStatus("live", "reject")).toThrow();
    expect(() => nextStatus("rejected", "reject")).toThrow();
    expect(() => nextStatus("rejected", "approve")).toThrow();
  });

  it("the owner edits while pending or rejected; saving sends it again (pending); approved is locked", () => {
    expect(ownerCanEdit("pending")).toBe(true);
    expect(ownerCanEdit("rejected")).toBe(true);
    expect(ownerCanEdit("approved")).toBe(false);
    expect(ownerCanEdit("live")).toBe(false);
    expect(statusAfterOwnerSave(null)).toBe("pending");
    expect(statusAfterOwnerSave("pending")).toBe("pending");
    expect(statusAfterOwnerSave("rejected")).toBe("pending");
    expect(() => statusAfterOwnerSave("approved")).toThrow();
    expect(() => statusAfterOwnerSave("live")).toThrow();
  });

  it("a rejected shop is never listed and never takes orders", () => {
    expect(isListed("rejected")).toBe(false);
    expect(isListed("pending")).toBe(false);
    expect(isListed("approved")).toBe(true);
    expect(takesOrders({ status: "rejected", walletAddress: WALLET })).toBe(false);
  });

  it("a reason is required, plain, and at most 280 characters", () => {
    expect(rejectReasonSchema.parse("  The SSM number doesn't match.  ")).toBe("The SSM number doesn't match.");
    expect(rejectReasonSchema.safeParse("   ").success).toBe(false);
    expect(rejectReasonSchema.safeParse("x".repeat(MAX_REJECT_REASON)).success).toBe(true);
    expect(rejectReasonSchema.safeParse("x".repeat(MAX_REJECT_REASON + 1)).success).toBe(false);
    expect(rejectReasonSchema.safeParse("bad\u0000byte").success).toBe(false);
    expect(rejectReasonSchema.safeParse("Two lines\nare fine").success).toBe(true);
  });

  it("the Verify step names each review state", () => {
    expect(REVIEW_CHIP).toEqual({ pending: "In review", approved: "Approved", live: "Live", rejected: "Not approved" });
  });

  it("lists applications first, then approved, then live, by name", () => {
    const rows = [
      { status: "live", name: "B" },
      { status: "pending", name: "Z" },
      { status: "approved", name: "A" },
      { status: "pending", name: "C" },
      { status: "rejected", name: "A" },
    ];
    expect(adminSort(rows).map((r) => `${r.status}:${r.name}`)).toEqual(["pending:C", "pending:Z", "approved:A", "live:B", "rejected:A"]);
  });
});

describe("table codes and links", () => {
  it("the takeaway code opens the menu at /m/<slug>/t/takeaway", () => {
    expect(takeawayLink("https://app.example/", "kopi-corner")).toBe("https://app.example/m/kopi-corner/t/takeaway");
    expect(shopPageLink("https://app.example/", "kopi-corner")).toBe("https://app.example/shops/kopi-corner");
  });

  it("the table count stays between 1 and 20", () => {
    expect(clampTables("12")).toBe(12);
    expect(clampTables(0)).toBe(1);
    expect(clampTables(99)).toBe(20);
    expect(clampTables("abc")).toBe(8);
    expect(clampTables(undefined)).toBe(8);
  });

  it("Splash takes no payment fee, so the set-up screen may say so", () => {
    expect(SPLASH_FEE_BPS).toBe(0);
  });
});
