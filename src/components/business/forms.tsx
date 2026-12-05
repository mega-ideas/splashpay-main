"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { LinkSimple, PaperPlaneTilt, Plus, Trash, Wallet } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { Chip } from "@/components/shops/shop-bits";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { Problem, useOwner } from "@/components/business/owner-session";
import { TableCodes } from "@/components/business/table-codes";
import { EMPTY_DRAFT, detailsMissing, toApplicationInput, useShopDraft, writeDraft, type DraftItem } from "@/components/business/draft";
import { proofJson } from "@/lib/client/wallet-proof";
import { formatRinggit, parseRinggit } from "@/lib/money";
import { MAX_ITEM_SEN, SHOP_CATEGORIES, categoryLabel } from "@/lib/shops";
import { MAX_MENU_ITEMS, OWNER_STATUS, applicationSchema, firstProblem, type MyApplication, type SettlementOption } from "@/lib/shop-applications";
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
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  maxLength?: number;
  optional?: boolean;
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
      <p className="text-[14px] text-sub">Your shop is approved, so its details are locked. To change them, ask Splash.</p>
      <PillLink href="/business/shop/ready" variant="secondary" className="self-start">
        See your shop
      </PillLink>
    </GlassCard>
  );
}

// ------------------------------------------------------------ step 1: details

function walletLabel(o: SettlementOption): string {
  if (o.kind === "splash") return "Your Splash wallet";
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
        Only wallets you&apos;ve proven are yours are offered. Splash never holds your money: customers pay straight into this wallet.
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
  if (me.application && me.application.status !== "pending") return <LockedNotice app={me.application} />;
  const chosen = draft.settlementWallet && me.settlementOptions.some((o) => o.address === draft.settlementWallet) ? draft.settlementWallet : wallet;

  return (
    <>
      {me.application ? (
        <p data-rise className="px-1 text-[14px] text-sub">
          You&apos;ve sent this already. Changes are saved when you send it again on the last step.
        </p>
      ) : null}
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
          hint="Shown in Shops on Splash, so people nearby find you."
          value={draft.city}
          maxLength={80}
          onChange={(city) => update({ city })}
        />
        <Field
          label="SSM registration number"
          optional
          placeholder="e.g. 202401012345"
          hint="Your business's number, not a personal ID. A Splash admin checks it before your shop is listed."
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

export function MenuEditor() {
  const { wallet, me } = useOwner();
  const { draft, update } = useShopDraft(wallet);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  if (me.application && me.application.status !== "pending") return <LockedNotice app={me.application} />;

  function add() {
    setProblem(null);
    let sen: number;
    try {
      sen = Number(parseRinggit(price));
    } catch {
      setProblem("Type the price in ringgit, e.g. 3.50.");
      return;
    }
    const item: DraftItem = { name: name.trim(), description: description.trim(), priceMyrSen: sen };
    if (!item.name) return setProblem("Give the item a name.");
    if (sen < 1 || sen > MAX_ITEM_SEN) return setProblem(`Prices go from RM 0.01 to ${formatRinggit(MAX_ITEM_SEN)}.`);
    if (draft.menu.some((m) => m.name.toLowerCase() === item.name.toLowerCase())) return setProblem(`"${item.name}" is on the menu already.`);
    if (draft.menu.length >= MAX_MENU_ITEMS) return setProblem(`Up to ${MAX_MENU_ITEMS} items for now.`);
    update({ menu: [...draft.menu, item] });
    setName("");
    setDescription("");
    setPrice("");
  }

  return (
    <>
      {draft.menu.length > 0 ? (
        <section data-rise aria-labelledby="your-menu-h" className="flex flex-col gap-2">
          <h2 id="your-menu-h" className="px-1 text-[15px] font-semibold">
            Your menu · {draft.menu.length} {draft.menu.length === 1 ? "item" : "items"}
          </h2>
          <ul aria-label="Your menu" className="glass flex flex-col divide-y divide-line">
            {draft.menu.map((m, i) => (
              <li key={`${m.name}-${i}`} className="flex items-center gap-3 py-2 pl-4 pr-1.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{m.name}</span>
                  {m.description ? <span className="block truncate text-[13px] text-sub">{m.description}</span> : null}
                </span>
                <span className="tabular shrink-0 text-[15px]">{formatRinggit(m.priceMyrSen)}</span>
                <button
                  type="button"
                  aria-label={`Remove ${m.name}`}
                  onClick={() => update({ menu: draft.menu.filter((_, k) => k !== i) })}
                  className="press grid h-11 w-11 shrink-0 place-items-center rounded-full text-sub"
                >
                  <Trash size={18} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <GlassCard className="flex flex-col gap-4 p-5">
        <h2 className="text-[16px] font-bold">Add an item</h2>
        <Field label="Item name" placeholder="e.g. Kopi O" value={name} maxLength={60} onChange={setName} />
        <Field label="Description" optional placeholder="e.g. Black coffee, local roast" value={description} maxLength={120} onChange={setDescription} />
        <Field label="Price (RM)" placeholder="3.50" inputMode="decimal" value={price} maxLength={9} onChange={setPrice} />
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

/** Next for a step: a link, or a disabled button saying what's missing (signed-in owners only). */
export function StepNext({ href, label, step }: { href: string; label: string; step: "details" | "menu" }) {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const { draft } = useShopDraft(address);
  // Signed out: the steps can be looked through; nothing is saved or sent.
  const missing = !address ? [] : step === "details" ? detailsMissing(draft) : draft.menu.length === 0 ? ["at least one menu item"] : [];
  if (missing.length === 0) {
    return (
      <PillLink href={href} size="lg">
        {label}
      </PillLink>
    );
  }
  return (
    <div className="flex flex-col items-center gap-1.5">
      <PillButton size="lg" disabled>
        {label}
      </PillButton>
      <span className="text-center text-[13px] text-sub">Add {missing.join(", ")} first.</span>
    </div>
  );
}

// ------------------------------------------------------------ step 4: send

export function SubmitApplication() {
  const { wallet, proof, me } = useOwner();
  const { draft } = useShopDraft(wallet);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const app = me.application;

  if (app && app.status !== "pending") return <LockedNotice app={app} />;

  const parsed = applicationSchema.safeParse(toApplicationInput(draft, wallet));
  const fixAt = !parsed.success ? (parsed.error.issues[0]?.path[0] === "menu" ? "/business/shop/menu-photo" : "/business/shop/details") : null;

  async function send() {
    if (!parsed.success) return;
    setBusy(true);
    setProblem(null);
    try {
      await proofJson("/api/business/shop", proof, toApplicationInput(draft, wallet));
      // The server has it now. While it's pending, the set-up screens load it back from there.
      writeDraft(wallet, { ...EMPTY_DRAFT, tables: draft.tables });
      router.push("/business/shop/ready");
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Couldn't send it. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlassCard className="flex flex-col gap-3 p-5">
      <h2 className="text-[18px] font-bold">{app ? "Send your changes" : "Send for approval"}</h2>
      <p className="text-[14px] text-sub">
        A Splash admin checks every shop before it appears in Shops on Splash and takes payments. Takings go straight to{" "}
        <span className="tabular font-mono">{short(toApplicationInput(draft, wallet).settlementWallet)}</span>, your own wallet.
      </p>
      {!parsed.success ? (
        <>
          <Problem text={firstProblem(parsed.error)} />
          {fixAt ? (
            <PillLink href={fixAt} variant="secondary" className="self-start">
              Fix it
            </PillLink>
          ) : null}
        </>
      ) : null}
      {problem ? <Problem text={problem} /> : null}
      <PillButton size="lg" onClick={send} disabled={busy || !parsed.success}>
        <PaperPlaneTilt size={20} weight="fill" />
        {busy ? "Sending…" : app ? "Send changes" : "Send for approval"}
      </PillButton>
    </GlassCard>
  );
}


/** Table codes whose count is kept in the set-up draft (for signed-in owners). */
export function DraftTableCodes({ appUrl, demo }: { appUrl: string; demo: { slug: string } | null }) {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const { draft, update } = useShopDraft(address);
  if (!address) return <TableCodes appUrl={appUrl} demo={demo} />;
  return <TableCodes appUrl={appUrl} demo={demo} tables={draft.tables} onTables={(tables) => update({ tables })} />;
}
