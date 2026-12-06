"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { ApplicationInput, MyApplication } from "@/lib/shop-applications";

// The set-up draft, kept on this phone (localStorage, per wallet) while the
// owner walks the steps. It holds only shop details: name, type, area, the
// optional SSM number, the chosen settlement wallet, the menu and a table
// count. Nothing personal. The details are sent when the owner leaves step 1
// (that creates the application); the menu when they leave step 3. The table
// count never leaves this phone.

export interface DraftItem {
  name: string;
  description: string;
  priceMyrSen: number;
  /** Menu section, e.g. "Drinks"; "" for none. Drafts from before categories have none. */
  category?: string;
}

export interface ShopDraft {
  name: string;
  category: string;
  city: string;
  ssmNo: string;
  /** null means "my own Splash wallet". */
  settlementWallet: string | null;
  menu: DraftItem[];
  tables: number;
}

export const EMPTY_DRAFT: ShopDraft = { name: "", category: "cafe", city: "", ssmNo: "", settlementWallet: null, menu: [], tables: 8 };

const EVENT = "splash-shop-draft";
const key = (wallet: string) => `splash-shop-draft:${wallet}`;

let cache: { raw: string | null; value: ShopDraft } = { raw: null, value: EMPTY_DRAFT };

function read(wallet: string | null): ShopDraft {
  if (!wallet || typeof window === "undefined") return EMPTY_DRAFT;
  const raw = localStorage.getItem(key(wallet));
  if (raw === cache.raw) return cache.value;
  let value = EMPTY_DRAFT;
  try {
    const p = raw ? (JSON.parse(raw) as Partial<ShopDraft>) : null;
    if (p && typeof p === "object") value = { ...EMPTY_DRAFT, ...p, menu: Array.isArray(p.menu) ? p.menu : [] };
  } catch {
    value = EMPTY_DRAFT;
  }
  cache = { raw, value };
  return value;
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

export function writeDraft(wallet: string, draft: ShopDraft | null) {
  if (draft) localStorage.setItem(key(wallet), JSON.stringify(draft));
  else localStorage.removeItem(key(wallet));
  window.dispatchEvent(new Event(EVENT));
}

/** The draft for this wallet, and a setter that merges a patch. */
export function useShopDraft(wallet: string | null) {
  const draft = useSyncExternalStore(
    subscribe,
    () => read(wallet),
    () => EMPTY_DRAFT,
  );
  const update = useCallback(
    (patch: Partial<ShopDraft>) => {
      if (!wallet) return;
      writeDraft(wallet, { ...read(wallet), ...patch });
    },
    [wallet],
  );
  return { draft, update };
}

/** Has the owner typed anything yet? */
export function isBlank(d: ShopDraft): boolean {
  return !d.name && !d.city && !d.ssmNo && d.menu.length === 0;
}

/** An application the owner can still change (pending or rejected), loaded back into the draft. */
export function draftFromApplication(a: MyApplication, ownWallet: string, tables = EMPTY_DRAFT.tables): ShopDraft {
  return {
    name: a.name,
    category: a.category,
    city: a.city ?? "",
    ssmNo: a.ssmNo ?? "",
    settlementWallet: a.settlementWallet === ownWallet ? null : a.settlementWallet,
    menu: a.menu.map((m) => ({ name: m.name, description: m.description, priceMyrSen: m.priceMyrSen, category: m.category ?? "" })),
    tables,
  };
}

/**
 * What's sent to the server. `withMenu: false` (step 1) leaves the menu out,
 * so the menu already saved stays as it is.
 */
export function toApplicationInput(d: ShopDraft, ownWallet: string, opts: { withMenu?: boolean } = {}): ApplicationInput {
  const base: ApplicationInput = {
    name: d.name,
    category: d.category as ApplicationInput["category"],
    city: d.city,
    ssmNo: d.ssmNo,
    settlementWallet: d.settlementWallet ?? ownWallet,
  };
  if (opts.withMenu === false) return base;
  return {
    ...base,
    menu: d.menu.map((m) => ({ name: m.name, description: m.description, priceMyrSen: m.priceMyrSen, category: m.category ?? "" })),
  };
}

/** What still blocks each step, in plain words. */
export function detailsMissing(d: ShopDraft): string[] {
  const out: string[] = [];
  if (!d.name.trim()) out.push("your shop's name");
  if (!d.city.trim()) out.push("the area");
  const ssm = d.ssmNo.replace(/[\s-]/g, "");
  if (ssm && !/^\d{12}$/.test(ssm)) out.push("a 12-digit SSM number (or leave it empty)");
  return out;
}
