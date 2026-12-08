"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bank, CaretRight, Lock, PencilSimple, UserPlus, UsersThree } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { cachedWalletProof, proofJson, useWalletProof } from "@/lib/client/wallet-proof";
import { WALLET_PROOF_HEADER } from "@/lib/wallet-proof";
import { EXCHANGES } from "@/lib/cashout";
import { NICKNAME_MAX, checkNickname } from "@/lib/nickname";
import { parseRmParam, sendHref } from "@/lib/send-link";
import type { TokenSymbol } from "@/lib/solana/tokens";
import { publicConfig } from "@/lib/config";
import { cn } from "@/lib/cn";
import type { ContactView } from "@/server/contacts";
import type { ExchangeAccountView } from "@/server/cashout";

const TONES: OrbTone[] = ["pink", "blue", "green", "gold", "violet", "teal"];
export function toneFor(handle: string): OrbTone {
  let h = 0;
  for (const c of handle) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length]!;
}

export function HandleAvatar({ handle }: { handle: string }) {
  return (
    <Orb tone={toneFor(handle)} size="md">
      <span className="text-[15px] font-bold">{handle.slice(0, 1).toUpperCase()}</span>
    </Orb>
  );
}

export interface ContactsState {
  items: ContactView[] | null;
  /** True when the list includes contacts the user saved (needs a wallet proof). */
  includesSaved: boolean;
  error: string | null;
  reload: () => void;
}

/**
 * Splash contacts for this wallet. Sends the cached wallet proof when there
 * is one, so saved contacts come back too; never asks the wallet to sign.
 */
export function useContacts(address: string | null): ContactsState {
  const [state, setState] = useState<Omit<ContactsState, "reload">>({ items: null, includesSaved: false, error: null });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!address) return;
    const ctrl = new AbortController();
    const proof = cachedWalletProof(address);
    fetch(`/api/contacts?wallet=${address}`, {
      signal: ctrl.signal,
      cache: "no-store",
      headers: proof ? { [WALLET_PROOF_HEADER]: proof } : undefined,
    })
      .then(async (r) => {
        const body = (await r.json().catch(() => ({}))) as { items?: ContactView[]; includesSaved?: boolean; error?: string };
        if (!r.ok) throw new Error(body.error ?? `Request failed (${r.status})`);
        const items = (body.items ?? []).map((c) => ({ ...c, nickname: c.nickname ?? null, saved: Boolean(c.saved), sentBefore: Boolean(c.sentBefore) }));
        setState({ items, includesSaved: Boolean(body.includesSaved), error: null });
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) setState((s) => ({ ...s, error: e instanceof Error ? e.message : "Couldn't load your contacts." }));
      });
    return () => ctrl.abort();
  }, [address, tick]);

  return { ...state, reload };
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
      {children}
    </span>
  );
}

/** Rename a saved recipient (their nickname is private to you). */
function RenameSheet({ contact, onClose, onSaved }: { contact: ContactView | null; onClose: () => void; onSaved: () => void }) {
  const getProof = useWalletProof();
  const [value, setValue] = useState(contact?.nickname ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const check = checkNickname(value);

  async function save(nickname: string | null) {
    if (!contact) return;
    setBusy(true);
    setError(null);
    try {
      const proof = await getProof();
      const r = await fetch("/api/contacts", {
        method: "PATCH",
        headers: { "content-type": "application/json", [WALLET_PROOF_HEADER]: proof },
        body: JSON.stringify({ address: contact.address, nickname }),
      });
      const body = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(body.error ?? `Request failed (${r.status})`);
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't rename this recipient.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={contact !== null} onClose={onClose} title={contact ? `Name @${contact.handle}` : "Rename"}>
      <label className="block">
        <span className="px-1 text-[13px] font-semibold text-sub">Nickname (optional)</span>
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={NICKNAME_MAX}
          placeholder="e.g. Mak"
          aria-label="Nickname"
          className="glass mt-1 min-h-14 w-full px-4 text-[17px] outline-none"
          style={{ borderRadius: 18 }}
        />
      </label>
      <p className={cn("mt-2 px-1 text-[13px]", check.ok ? "text-sub" : "text-red")}>
        {check.ok ? "Only you see this name. Their @handle stays the same." : check.reason}
      </p>
      {error ? (
        <p role="alert" className="mt-2 px-1 text-[13px] font-semibold text-red">
          {error}
        </p>
      ) : null}
      <PillButton size="lg" className="mt-4" disabled={!check.ok || busy} onClick={() => check.ok && save(check.nickname)}>
        {busy ? "Saving…" : "Save name"}
      </PillButton>
      {contact?.nickname ? (
        <PillButton variant="ghost" className="mt-2 w-full" disabled={busy} onClick={() => save(null)}>
          Remove name
        </PillButton>
      ) : null}
    </Sheet>
  );
}

export function RecipientsScreen({ carry = {} }: { carry?: { rm?: string; token?: TokenSymbol | null } }) {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const contacts = useContacts(address);
  const getProof = useWalletProof();
  const [accounts, setAccounts] = useState<ExchangeAccountView[] | null>(null);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<ContactView | null>(null);
  const rmSen = carry.rm ? parseRmParam(carry.rm) : null;

  // Saved exchange addresses straight away if this tab already proved the wallet.
  useEffect(() => {
    if (!address) return;
    const proof = cachedWalletProof(address);
    if (!proof) return;
    let live = true;
    proofJson<{ items: ExchangeAccountView[] }>("/api/cash-out/accounts", proof)
      .then((r) => live && setAccounts(r.items))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [address]);

  async function unlock() {
    setBusy(true);
    setUnlockError(null);
    try {
      const proof = await getProof();
      const r = await proofJson<{ items: ExchangeAccountView[] }>("/api/cash-out/accounts", proof);
      setAccounts(r.items);
      contacts.reload();
    } catch (e) {
      setUnlockError(e instanceof Error ? e.message : "Couldn't load your saved recipients.");
    } finally {
      setBusy(false);
    }
  }

  if (!wallet.configured || !address) {
    return (
      <GlassCard data-rise strong className="flex flex-col items-start gap-3 p-5">
        <Orb tone="pink" size="lg">
          <UsersThree size={26} weight="fill" />
        </Orb>
        <h2 className="text-[20px] font-bold">Sign in to see your recipients</h2>
        <p className="text-[15px] text-sub">Splashz users you send to, and your own exchange accounts for cashing out.</p>
        {wallet.configured ? (
          <PillButton onClick={wallet.login}>Sign in</PillButton>
        ) : (
          <p className="text-[13px] text-sub">Sign-in isn&apos;t set up on this deployment (NEXT_PUBLIC_PRIVY_APP_ID).</p>
        )}
      </GlassCard>
    );
  }

  const locked = !contacts.includesSaved || accounts === null;

  return (
    <>
      <Link data-rise href="/recipients/new" className="glass press flex min-h-16 items-center gap-3 p-3">
        <Orb tone="pink" size="md">
          <UserPlus size={20} weight="fill" />
        </Orb>
        <span className="flex-1">
          <span className="block text-[16px] font-semibold">Add recipient</span>
          <span className="block text-[13px] text-sub">A Splashz user, by their @handle</span>
        </span>
        <CaretRight size={16} className="text-sub" aria-hidden="true" />
      </Link>

      <section data-rise className="flex flex-col gap-2" aria-labelledby="splash-users">
        <h2 id="splash-users" className="px-1 text-[15px] font-semibold text-sub">
          {publicConfig.feesSponsored ? "Splashz users · free, arrives in seconds" : "Splashz users · arrives in seconds"}
        </h2>
        <GlassCard rise={false} className="px-4 py-1">
          {contacts.error && !contacts.items ? (
            <p className="py-4 text-[14px] text-sub">Couldn&apos;t load your contacts. {contacts.error}</p>
          ) : !contacts.items ? (
            <div className="my-3 h-12 animate-pulse rounded-2xl" style={{ background: "var(--chip-neutral-bg)" }} />
          ) : contacts.items.length === 0 ? (
            <p className="py-4 text-[14px] text-sub">No one yet. Add someone by their @handle, or send to them once and they&apos;ll show here.</p>
          ) : (
            <ul aria-label="Splashz contacts">
              {contacts.items.map((c, i) => (
                <li key={c.address} className={cn("flex items-center gap-2", i > 0 && "border-t border-line")}>
                  <Link
                    href={sendHref({ to: c.handle, rmSen, token: carry.token ?? null })}
                    aria-label={`Send to @${c.handle}`}
                    className="press flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2.5"
                  >
                    <HandleAvatar handle={c.handle} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-semibold">{c.nickname ?? `@${c.handle}`}</span>
                      <span className="block truncate text-[13px] text-sub">
                        {c.nickname ? `@${c.handle} · ` : ""}
                        {c.saved ? "Saved" : "Sent before"} · Splashz user · ··{c.address.slice(-4)}
                      </span>
                    </span>
                  </Link>
                  {c.saved ? (
                    <button
                      type="button"
                      onClick={() => setRenaming(c)}
                      aria-label={`Rename @${c.handle}`}
                      className="press grid h-11 w-11 shrink-0 place-items-center rounded-full text-sub"
                    >
                      <PencilSimple size={18} />
                    </button>
                  ) : (
                    <CaretRight size={16} className="mr-3 shrink-0 text-sub" aria-hidden="true" />
                  )}
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
      </section>

      <section data-rise className="flex flex-col gap-2" aria-labelledby="my-exchanges">
        <h2 id="my-exchanges" className="px-1 text-[15px] font-semibold text-sub">
          My exchange accounts · cash out to RM
        </h2>
        <GlassCard rise={false} className="px-4 py-1">
          {accounts === null ? (
            <p className="py-4 text-[14px] text-sub">Your saved Hata and BLOX addresses show here once you confirm it&apos;s you.</p>
          ) : accounts.length === 0 ? (
            <Link href="/cash-out" className="press flex min-h-16 items-center gap-3 py-2.5">
              <Orb tone="violet" size="md">
                <Bank size={20} weight="fill" />
              </Orb>
              <span className="flex-1">
                <span className="block text-[16px] font-semibold">Add my Hata or BLOX address</span>
                <span className="block text-[13px] text-sub">Cash out to your own exchange account</span>
              </span>
              <CaretRight size={16} className="text-sub" aria-hidden="true" />
            </Link>
          ) : (
            <ul aria-label="My exchange accounts">
              {accounts.map((a, i) => (
                <li key={a.id} className={cn(i > 0 && "border-t border-line")}>
                  <Link href={a.exchange === "blox" ? "/cash-out?route=blox" : "/cash-out"} className="press flex min-h-16 items-center gap-3 py-2.5">
                    <Orb tone="violet" size="md">
                      <Bank size={20} weight="fill" />
                    </Orb>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-semibold">My {EXCHANGES[a.exchange].name}</span>
                      <span className="block truncate text-[13px] text-sub">
                        ··{a.last4} · {EXCHANGES[a.exchange].routeNote}
                      </span>
                    </span>
                    <CaretRight size={16} className="text-sub" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
      </section>

      {locked ? (
        <div data-rise className="flex flex-col gap-2">
          <PillButton variant="secondary" onClick={unlock} disabled={busy}>
            <Lock size={18} weight="bold" aria-hidden="true" />
            {busy ? "Confirming…" : "Confirm it's you to see saved recipients"}
          </PillButton>
          <p className="px-1 text-center text-[12px] text-sub">You sign a message once. It can&apos;t move money.</p>
          {unlockError ? (
            <p role="alert" className="px-1 text-[13px] font-semibold text-red">
              {unlockError}
            </p>
          ) : null}
        </div>
      ) : null}

      <section data-rise className="flex flex-col gap-2" aria-labelledby="banks">
        <h2 id="banks" className="px-1 text-[15px] font-semibold text-sub">
          Malaysian bank accounts · paid in RM
        </h2>
        <GlassCard rise={false} className="flex items-start gap-3 p-4">
          <Orb tone="teal" size="md">
            <Bank size={20} weight="fill" />
          </Orb>
          <span className="flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-[16px] font-semibold">Pay a bank account by DuitNow</span>
              <Chip>Coming soon</Chip>
            </span>
            <span className="mt-1 block text-[14px] text-sub">You&apos;d send stablecoins and a licensed partner pays the account in RM. Not available yet.</span>
          </span>
        </GlassCard>
      </section>
      {renaming ? <RenameSheet key={renaming.address} contact={renaming} onClose={() => setRenaming(null)} onSaved={contacts.reload} /> : null}
    </>
  );
}
