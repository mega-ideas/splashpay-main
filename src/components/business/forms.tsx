"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, LinkSimple, PencilSimple, Plus, Trash, WarningCircle, Wallet, X } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { Chip } from "@/components/shops/shop-bits";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { Problem, invalidateMyShop, useMyShop, useOwner } from "@/components/business/owner-session";
import { TableCodes } from "@/components/business/table-codes";
import { detailsMissing, toApplicationInput, useShopDraft, type DraftItem } from "@/components/business/draft";
import { proofJson, useWalletProof } from "@/lib/client/wallet-proof";
import { formatRinggit } from "@/lib/money";
import { SHOP_CATEGORIES, categoryLabel } from "@/lib/shops";
import {
  MAX_MENU_CATEGORY,
  MENU_CATEGORY_SUGGESTIONS,
  OWNER_STATUS,
  applicationSchema,
  checkMenuItem,
  firstProblem,
  ownerCanEdit,
  type MenuItemEntry,
  type MyApplication,
  type SettlementOption,
} from "@/lib/shop-applications";
import { cn } from "@/lib/cn";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

const INPUT = "glass min-h-12 w-full px-4 text-[16px] placeholder:text-faint";

export function Field({
  label,
  hint,
  value,
  onChange,
  placeholder,
  inputMode,
  maxLength,
  optional,
  list,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  maxLength?: number;
  optional?: boolean;
  /** id of a <datalist> with suggestions. */
  list?: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="px-1 text-[14px] font-semibold">
        {label}
        {optional ? <span className="font-normal text-sub"> (optional)</span> : null}
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        inputMode={inputMode}
        maxLength={maxLength}
        list={list}
        autoComplete="off"
        className={INPUT}
        style={{ borderRadius: 16 }}
      />
      {hint ? <span className="px-1 text-[13px] text-sub">{hint}</span> : null}
    </div>
  );
}

/** Shown instead of the forms once a Splash admin has approved the shop. */
export function LockedNotice({ app }: { app: MyApplication }) {
  return (
    <GlassCard className="flex flex-col gap-2 p-5">
      <div className="flex items-center gap-2">
        <Chip tone={app.status === "live" ? "teal" : "gold"}>{OWNER_STATUS[app.status].label}</Chip>
        <span className="truncate text-[15px] font-semibold">{app.name}</span>
      </div>
      <p className="text-[14px] text-sub">Your shop is approved, so its details are locked. To change them, ask Splashz.</p>
      <PillLink href="/business/shop/ready" variant="secondary" className="self-start">
        See your shop
      </PillLink>
    </GlassCard>
  );
}

/** "Not approved" with the admin's reason, on the screens where the owner fixes it. */
export function RejectedNotice({ app }: { app: MyApplication }) {
  return (
    <GlassCard strong className="flex flex-col gap-2 p-5" role="status">
      <div className="flex items-center gap-2">
        <WarningCircle size={20} weight="fill" style={{ color: "var(--red-text)" }} aria-hidden="true" />
        <h2 className="text-[17px] font-bold">{OWNER_STATUS.rejected.label}</h2>
      </div>
      {app.rejectReason ? (
        <p className="text-[15px]">
          <span className="text-sub">Splashz says: </span>
          <span className="font-semibold">{app.rejectReason}</span>
        </p>
      ) : null}
      <p className="text-[14px] text-sub">Fix it here, then continue. That sends it again for review.</p>
    </GlassCard>
  );
}

// ------------------------------------------------------------ step 1: details

function walletLabel(o: SettlementOption): string {
  if (o.kind === "splash") return "Your Splashz wallet";
  if (o.kind === "phantom") return "Phantom (linked)";
  if (o.kind === "metamask") return "MetaMask (linked)";
  if (o.kind === "binance_web3") return "Binance Web3 Wallet (linked)";
  return "Linked wallet";
}

function SettlementPicker({ options, chosen, onChoose }: { options: SettlementOption[]; chosen: string; onChoose: (a: string) => void }) {
  return (
    <section aria-labelledby="takings-h" className="flex flex-col gap-2">
      <h2 id="takings-h" className="px-1 text-[15px] font-semibold">
        Where takings go
      </h2>
      <GlassCard rise={false} className="px-4">
        <div role="radiogroup" aria-labelledby="takings-h">
          {options.map((o, i) => (
            <button
              key={o.address}
              type="button"
              role="radio"
              aria-checked={o.address === chosen}
              onClick={() => onChoose(o.address)}
              className={cn("press flex min-h-[64px] w-full items-center gap-3 py-3 text-left", i > 0 && "border-t border-line")}
            >
              <Orb tone={o.kind === "splash" ? "teal" : "violet"} size="md">
                <Wallet size={20} weight="fill" />
              </Orb>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">{walletLabel(o)}</span>
                <span className="tabular block font-mono text-[13px] text-sub">{short(o.address)}</span>
              </span>
              <span
                aria-hidden="true"
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2"
                style={{ borderColor: o.address === chosen ? "var(--text)" : "var(--line)" }}
              >
                {o.address === chosen ? <span className="h-3 w-3 rounded-full" style={{ background: "var(--text)" }} /> : null}
              </span>
            </button>
          ))}
        </div>
      </GlassCard>
      <p className="px-1 text-[13px] text-sub">
        Only wallets you&apos;ve proven are yours are offered. Splashz never holds your money: customers pay straight into this wallet.
      </p>
      <PillLink href="/add/link" variant="secondary" className="self-start">
        <LinkSimple size={18} weight="bold" />
        Link another wallet
      </PillLink>
    </section>
  );
}

export function DetailsForm() {
  const { wallet, me } = useOwner();
  const { draft, update } = useShopDraft(wallet);
  const app = me.application;
  if (app && !ownerCanEdit(app.status)) return <LockedNotice app={app} />;
  const chosen = draft.settlementWallet && me.settlementOptions.some((o) => o.address === draft.settlementWallet) ? draft.settlementWallet : wallet;

  return (
    <>
      {app?.status === "rejected" ? (
        <RejectedNotice app={app} />
      ) : (
        <p data-rise className="px-1 text-[14px] text-sub">
          {app
            ? "Sent for review. Your changes are saved when you continue."
            : "When you continue, your details go to Splashz for review. You can build your menu while we check."}
        </p>
      )}
      <GlassCard className="flex flex-col gap-4 p-5">
        <Field label="Shop name" placeholder="Your shop's name" value={draft.name} maxLength={60} onChange={(name) => update({ name })} />
        <div className="flex flex-col gap-1.5">
          <span id="type-label" className="px-1 text-[14px] font-semibold">
            Type
          </span>
          <div role="radiogroup" aria-labelledby="type-label" className="flex flex-wrap gap-2">
            {SHOP_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={draft.category === c}
                onClick={() => update({ category: c })}
                className={cn("press min-h-11 rounded-full px-4 text-[14px] font-semibold", draft.category === c ? "btn-primary" : "btn-secondary")}
              >
                {categoryLabel(c)}
              </button>
            ))}
          </div>
        </div>
        <Field
          label="Area"
          placeholder="e.g. SS2, Petaling Jaya"
          hint="Shown in Shops on Splashz, so people nearby find you."
          value={draft.city}
          maxLength={80}
          onChange={(city) => update({ city })}
        />
        <Field
          label="SSM registration number"
          optional
          placeholder="e.g. 202401012345"
          hint="Your business's number, not a personal ID. A Splashz admin checks it before your shop is listed."
          inputMode="numeric"
          value={draft.ssmNo}
          maxLength={14}
          onChange={(ssmNo) => update({ ssmNo })}
        />
      </GlassCard>

      <SettlementPicker options={me.settlementOptions} chosen={chosen} onChoose={(a) => update({ settlementWallet: a === wallet ? null : a })} />
    </>
  );
}

// ------------------------------------------------------------ step 3: menu

const toEntry = (m: DraftItem): MenuItemEntry => ({
  name: m.name,
  description: m.description,
  price: formatRinggit(m.priceMyrSen, { bare: true }),
  category: m.category ?? "",
});
const EMPTY_ENTRY: MenuItemEntry = { name: "", description: "", price: "", category: "" };

/** Name, price, category and description of one item: used to add an item and to change one in place. */
function ItemFields({ entry, onChange, listId }: { entry: MenuItemEntry; onChange: (e: MenuItemEntry) => void; listId: string }) {
  return (
    <>
      <Field label="Item name" placeholder="e.g. Kopi O" value={entry.name} maxLength={60} onChange={(name) => onChange({ ...entry, name })} />
      <Field label="Price (RM)" placeholder="3.50" inputMode="decimal" value={entry.price} maxLength={9} onChange={(price) => onChange({ ...entry, price })} />
      <Field
        label="Category"
        optional
        placeholder="e.g. Drinks"
        hint="Your menu is grouped by category for customers."
        list={listId}
        value={entry.category}
        maxLength={MAX_MENU_CATEGORY}
        onChange={(category) => onChange({ ...entry, category })}
      />
      <Field
        label="Description"
        optional
        placeholder="e.g. Black coffee, local roast"
        value={entry.description}
        maxLength={120}
        onChange={(description) => onChange({ ...entry, description })}
      />
    </>
  );
}

export function MenuEditor() {
  const { wallet, me } = useOwner();
  const { draft, update } = useShopDraft(wallet);
  const listId = useId();
  const [entry, setEntry] = useState<MenuItemEntry>(EMPTY_ENTRY);
  const [problem, setProblem] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ index: number; entry: MenuItemEntry; problem: string | null } | null>(null);
  const app = me.application;
  if (app && !ownerCanEdit(app.status)) return <LockedNotice app={app} />;

  const suggestions = [...new Set([...MENU_CATEGORY_SUGGESTIONS, ...draft.menu.map((m) => m.category ?? "").filter(Boolean)])];

  function add() {
    setProblem(null);
    const r = checkMenuItem(entry, draft.menu);
    if (!r.ok) return setProblem(r.problem);
    update({ menu: [...draft.menu, r.item] });
    // Keep the category: items are usually added a section at a time.
    setEntry({ ...EMPTY_ENTRY, category: entry.category });
  }

  function save() {
    if (!editing) return;
    const r = checkMenuItem(editing.entry, draft.menu, editing.index);
    if (!r.ok) return setEditing({ ...editing, problem: r.problem });
    update({ menu: draft.menu.map((m, k) => (k === editing.index ? r.item : m)) });
    setEditing(null);
  }

  return (
    <>
      {app?.status === "rejected" ? <RejectedNotice app={app} /> : null}
      <datalist id={listId}>
        {suggestions.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      {draft.menu.length > 0 ? (
        <section data-rise aria-labelledby="your-menu-h" className="flex flex-col gap-2">
          <h2 id="your-menu-h" className="px-1 text-[15px] font-semibold">
            Your menu · {draft.menu.length} {draft.menu.length === 1 ? "item" : "items"}
          </h2>
          <ul aria-label="Your menu" className="glass flex flex-col divide-y divide-line">
            {draft.menu.map((m, i) =>
              editing?.index === i ? (
                <li key={`edit-${i}`} className="flex flex-col gap-3 p-4" aria-label={`Change ${m.name}`}>
                  <ItemFields entry={editing.entry} onChange={(e) => setEditing({ ...editing, entry: e })} listId={listId} />
                  {editing.problem ? <Problem text={editing.problem} /> : null}
                  <div className="flex flex-wrap gap-2">
                    <PillButton onClick={save}>
                      <Check size={18} weight="bold" />
                      Save item
                    </PillButton>
                    <PillButton variant="secondary" onClick={() => setEditing(null)}>
                      <X size={18} weight="bold" />
                      Cancel
                    </PillButton>
                  </div>
                </li>
              ) : (
                <li key={`${m.name}-${i}`} className="flex items-center gap-2 py-2 pl-4 pr-1.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{m.name}</span>
                    {m.category || m.description ? (
                      <span className="block truncate text-[13px] text-sub">{[m.category, m.description].filter(Boolean).join(" · ")}</span>
                    ) : null}
                  </span>
                  <span className="tabular shrink-0 text-[15px]">{formatRinggit(m.priceMyrSen)}</span>
                  <button
                    type="button"
                    aria-label={`Change ${m.name}`}
                    onClick={() => setEditing({ index: i, entry: toEntry(m), problem: null })}
                    className="press grid h-11 w-11 shrink-0 place-items-center rounded-full text-sub"
                  >
                    <PencilSimple size={18} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${m.name}`}
                    onClick={() => {
                      setEditing(null);
                      update({ menu: draft.menu.filter((_, k) => k !== i) });
                    }}
                    className="press grid h-11 w-11 shrink-0 place-items-center rounded-full text-sub"
                  >
                    <Trash size={18} />
                  </button>
                </li>
              ),
            )}
          </ul>
        </section>
      ) : null}

      <GlassCard className="flex flex-col gap-4 p-5">
        <h2 className="text-[16px] font-bold">Add an item</h2>
        <ItemFields entry={entry} onChange={setEntry} listId={listId} />
        {problem ? <Problem text={problem} /> : null}
        <PillButton onClick={add} className="self-start">
          <Plus size={18} weight="bold" />
          Add to menu
        </PillButton>
      </GlassCard>
    </>
  );
}

// ------------------------------------------------------------ step nav

/**
 * Next for a step. Signed out, a plain link: the steps can be looked through
 * and nothing is sent. Signed in, it saves first: the details on leaving step
 * 1 (which creates the application), the menu too on leaving step 3 and on
 * Finish. An approved shop is locked, so it just moves on.
 */
export function StepNext({ href, label, step }: { href: string; label: string; step: "details" | "menu" | "tables" }) {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const { draft } = useShopDraft(address);
  const { me } = useMyShop();
  const getProof = useWalletProof();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const app = me?.application ?? null;

  if (!address || (app && !ownerCanEdit(app.status))) {
    return (
      <PillLink href={href} size="lg">
        {label}
      </PillLink>
    );
  }

  const missing = [...detailsMissing(draft), ...(step !== "details" && draft.menu.length === 0 ? ["at least one menu item"] : [])];
  if (missing.length > 0) {
    return (
      <div className="flex flex-col items-center gap-1.5">
        <PillButton size="lg" disabled>
          {label}
        </PillButton>
        <span className="text-center text-[13px] text-sub">Add {missing.join(", ")} first.</span>
      </div>
    );
  }

  async function go() {
    if (!address) return;
    setBusy(true);
    setProblem(null);
    try {
      const input = toApplicationInput(draft, address, { withMenu: step !== "details" });
      const parsed = applicationSchema.safeParse(input);
      if (!parsed.success) throw new Error(firstProblem(parsed.error));
      // The application names the wallet the shop is paid into: a signature from the last 10 minutes.
      const proof = await getProof({ fresh: true });
      await proofJson("/api/business/shop", proof, input);
      invalidateMyShop();
      router.push(href);
    } catch (e) {
      setProblem(e instanceof Error && e.message ? e.message : "Couldn't save it. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <PillButton size="lg" onClick={go} disabled={busy}>
        {busy ? "Saving…" : label}
      </PillButton>
      {problem ? <Problem text={problem} /> : null}
    </div>
  );
}

/** Step 4's note on what Finish does (inside OwnerSession, which also loads a saved application into the draft). */
export function TablesNote() {
  const { me } = useOwner();
  const app = me.application;
  if (app?.status === "rejected") return <RejectedNotice app={app} />;
  if (app && !ownerCanEdit(app.status)) return null;
  return (
    <p data-rise className="px-1 text-[14px] text-sub">
      {app ? "Finish saves your menu and shows where your shop stands." : "Finish sends your shop to Splashz for review."}
    </p>
  );
}

/**
 * Table codes on step 4. The count is kept in the set-up draft. Once the
 * owner has sent their details, the codes are their own shop's links.
 */
export function DraftTableCodes({ appUrl, demo }: { appUrl: string; demo: { slug: string } | null }) {
  const { address, me } = useMyShop();
  const { draft, update } = useShopDraft(address);
  if (!address) return <TableCodes appUrl={appUrl} demo={demo} />;
  const app = me?.application ?? null;
  const shop = app ? { slug: app.slug, label: app.name, live: app.status === "live" } : null;
  return <TableCodes appUrl={appUrl} demo={demo} shop={shop} tables={draft.tables} onTables={(tables) => update({ tables })} />;
}
