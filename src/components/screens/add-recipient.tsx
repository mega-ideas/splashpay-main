"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { At, Bank, CheckCircle, ShieldWarning, UserPlus, WarningCircle } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { HandleAvatar } from "@/components/screens/recipients";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { cachedWalletProof, proofJson, useWalletProof } from "@/lib/client/wallet-proof";
import { WALLET_PROOF_HEADER } from "@/lib/wallet-proof";
import { normalizeHandle } from "@/lib/handles";
import { addressesLookAlike } from "@/lib/lookalike";
import { AddressCompare } from "@/components/pay/address-compare";
import { NICKNAME_MAX, checkNickname } from "@/lib/nickname";
import { publicConfig } from "@/lib/config";
import { cn } from "@/lib/cn";
import type { Contact, RecipientAssessment } from "@/server/contacts";

type Lookup =
  | { state: "idle" }
  | { state: "looking"; handle: string }
  | { state: "missing"; handle: string; reason: string }
  | { state: "found"; handle: string; address: string; check: RecipientAssessment | null; checkError: string | null };

const tail = (address: string) => `··${address.slice(-4)}`;

function Warning({ tone, children }: { tone: "red" | "gold"; children: React.ReactNode }) {
  return (
    <p
      className="flex items-start gap-2 rounded-2xl px-3.5 py-3 text-[14px]"
      style={{ background: tone === "red" ? "var(--chip-red-bg)" : "var(--chip-gold-bg)", color: tone === "red" ? "var(--red-text)" : "var(--gold-text)" }}
    >
      <ShieldWarning size={20} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

function SplashUserForm({ address }: { address: string }) {
  const getProof = useWalletProof();
  const [input, setInput] = useState("");
  const [lookup, setLookup] = useState<Lookup>({ state: "idle" });
  const [ackedFor, setAckedFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<(Contact & { nickname?: string | null }) | null>(null);
  const [nickname, setNickname] = useState("");
  /** Bumped by "Try again" to re-run the lookup and safety check. */
  const [attempt, setAttempt] = useState(0);
  const nick = checkNickname(nickname);

  const h = normalizeHandle(input);

  // @handle -> wallet through /api/handles, then the address-poisoning check (debounced).
  useEffect(() => {
    if (h.length < 3) return;
    const ctrl = new AbortController();
    const t = window.setTimeout(async () => {
      setLookup({ state: "looking", handle: h });
      try {
        const r = await fetch(`/api/handles/${encodeURIComponent(h)}`, { signal: ctrl.signal });
        const body = (await r.json().catch(() => ({}))) as { handle?: string; address?: string; error?: string };
        if (!r.ok || !body.handle || !body.address) {
          setLookup({ state: "missing", handle: h, reason: body.error ?? "No Splashz user with that handle." });
          return;
        }
        const found = { handle: body.handle, address: body.address };
        setLookup({ state: "found", ...found, check: null, checkError: null });
        const proof = cachedWalletProof(address);
        const c = await fetch(`/api/contacts/check?wallet=${address}&handle=${encodeURIComponent(found.handle)}`, {
          signal: ctrl.signal,
          headers: proof ? { [WALLET_PROOF_HEADER]: proof } : undefined,
        });
        const cb = (await c.json().catch(() => ({}))) as Partial<Contact & RecipientAssessment> & { error?: string };
        if (!c.ok || typeof cb.firstTime !== "boolean") {
          setLookup({ state: "found", ...found, check: null, checkError: cb.error ?? "Couldn't run the safety check." });
          return;
        }
        // Trust the check's own answer for the address it checked.
        setLookup({
          state: "found",
          handle: found.handle,
          address: cb.address ?? found.address,
          check: { isMe: Boolean(cb.isMe), firstTime: cb.firstTime, lookalike: cb.lookalike ?? null, handleMoved: cb.handleMoved ?? null },
          checkError: null,
        });
      } catch {
        if (!ctrl.signal.aborted) setLookup({ state: "missing", handle: h, reason: "Couldn't check that handle." });
      }
    }, 300);
    return () => {
      ctrl.abort();
      window.clearTimeout(t);
    };
  }, [h, address, attempt]);

  const current = lookup.state !== "idle" && lookup.handle === h ? lookup : null;
  const found = current?.state === "found" ? current : null;
  const check = found?.check ?? null;
  const needsAck = Boolean(check && (check.firstTime || check.lookalike || check.handleMoved));
  const acked = needsAck && ackedFor === found?.address;
  const canSave = Boolean(found && check && !check.isMe && (!needsAck || acked) && nick.ok && !busy);

  async function save() {
    if (!found || !canSave) return;
    setBusy(true);
    setError(null);
    try {
      const proof = await getProof();
      const named = nick.ok ? nick.nickname : null;
      const r = await proofJson<{ contact: Contact & { nickname?: string | null } }>("/api/contacts", proof, {
        handle: found.handle,
        acknowledged: acked,
        ...(named ? { nickname: named } : {}),
      });
      setSaved(r.contact);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save this recipient.");
    } finally {
      setBusy(false);
    }
  }

  if (saved) {
    return (
      <GlassCard data-rise strong className="flex flex-col items-start gap-3 p-5">
        <Orb tone="green" size="lg">
          <CheckCircle size={26} weight="fill" />
        </Orb>
        <h2 className="text-[20px] font-bold">{saved.nickname ? `${saved.nickname} (@${saved.handle}) is saved` : `@${saved.handle} is saved`}</h2>
        <p className="text-[15px] text-sub">Pinned to the wallet ending {tail(saved.address)}. If their handle ever points somewhere else, Splashz will warn you.</p>
        <PillLink href={`/send?to=${encodeURIComponent(saved.handle)}`}>Send to @{saved.handle}</PillLink>
        <PillLink href="/recipients" variant="ghost">
          Back to recipients
        </PillLink>
      </GlassCard>
    );
  }

  return (
    <>
      <div data-rise className="flex flex-col gap-2">
        <label className="glass flex items-center gap-2 px-4" style={{ borderRadius: 18 }}>
          <At size={20} className="text-sub" aria-hidden="true" />
          <input
            value={input}
            onChange={(e) => setInput(normalizeHandle(e.target.value))}
            placeholder="handle"
            aria-label="Splashz @handle"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="min-h-14 flex-1 bg-transparent text-[18px] outline-none"
          />
        </label>
        <p className="px-1 text-[13px] text-sub">{publicConfig.feesSponsored ? "Splashz to Splashz is free and arrives in seconds." : "Splashz to Splashz arrives in seconds."}</p>
      </div>

      {current?.state === "looking" ? <p className="px-1 text-[14px] text-sub">Looking up @{h}…</p> : null}
      {current?.state === "missing" ? (
        <p className="flex items-center gap-2 px-1 text-[14px] text-red">
          <WarningCircle size={18} aria-hidden="true" /> Not found. {current.reason}
        </p>
      ) : null}

      {found ? (
        <GlassCard data-rise className="flex items-center gap-3 p-4">
          <HandleAvatar handle={found.handle} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[16px] font-semibold">@{found.handle}</span>
            <span className="block text-[13px] text-sub">Splashz user · wallet {tail(found.address)}</span>
          </span>
        </GlassCard>
      ) : null}

      {found ? (
        <label data-rise className="block">
          <span className="px-1 text-[13px] font-semibold text-sub">Nickname (optional)</span>
          <input
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={NICKNAME_MAX}
            placeholder="e.g. Abang Ravi"
            aria-label="Nickname (optional)"
            className="glass mt-1 min-h-14 w-full px-4 text-[17px] outline-none"
            style={{ borderRadius: 18 }}
          />
          <span className={cn("mt-1 block px-1 text-[12px]", nick.ok ? "text-sub" : "text-red")}>
            {nick.ok ? "Only you see this name." : nick.reason}
          </span>
        </label>
      ) : null}

      {found && found.checkError ? (
        <div className="flex flex-col gap-2">
          <Warning tone="red">{found.checkError}</Warning>
          <PillButton variant="secondary" className="self-start" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </PillButton>
        </div>
      ) : null}
      {found && !check && !found.checkError ? <p className="px-1 text-[14px] text-sub">Checking it&apos;s safe…</p> : null}

      {check?.isMe ? <Warning tone="gold">That&apos;s you. You can&apos;t add yourself.</Warning> : null}
      {check && !check.isMe && check.handleMoved ? (
        <Warning tone="red">
          You saved @{check.handleMoved.handle} for the wallet ending {tail(check.handleMoved.address)}. This handle now points to {tail(found!.address)}. Don&apos;t
          save it until you&apos;ve checked with them.
        </Warning>
      ) : null}
      {check && !check.isMe && check.lookalike ? (
        <Warning tone="red">
          This looks like @{check.lookalike.handle} ({tail(check.lookalike.address)}), but it&apos;s a different wallet. Scammers copy names and addresses.
        </Warning>
      ) : null}
      {check && !check.isMe && check.lookalike && addressesLookAlike(check.lookalike.address, found!.address) ? (
        <AddressCompare
          candidate={found!.address}
          candidateLabel={`@${found!.handle}'s wallet`}
          known={check.lookalike.address}
          knownLabel={`@${check.lookalike.handle}'s wallet`}
        />
      ) : null}
      {check && !check.isMe && check.firstTime && !check.lookalike && !check.handleMoved ? (
        <Warning tone="gold">
          First time with @{found!.handle}. Ask them to confirm their wallet ends in {tail(found!.address)} before you save.
        </Warning>
      ) : null}

      {needsAck && check && !check.isMe ? (
        <label className="flex min-h-11 items-center gap-3 px-1 text-[14px] font-semibold">
          <input
            type="checkbox"
            checked={acked}
            onChange={(e) => setAckedFor(e.target.checked ? found!.address : null)}
            className="h-5 w-5 accent-[var(--text)]"
          />
          I checked it&apos;s really them
        </label>
      ) : null}

      {error ? (
        <p role="alert" className="px-1 text-[13px] font-semibold text-red">
          {error}
        </p>
      ) : null}

      <PillButton data-rise size="lg" disabled={!canSave} onClick={save}>
        <UserPlus size={20} weight="bold" aria-hidden="true" />
        {busy ? "Saving…" : "Save recipient"}
      </PillButton>
      <p className="px-1 text-center text-[12px] text-sub">You sign a message to save. It can&apos;t move money.</p>
    </>
  );
}

export function AddRecipientScreen() {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const [tab, setTab] = useState<"bank" | "user">("user");

  if (!wallet.configured || !address) {
    return (
      <GlassCard data-rise strong className="flex flex-col items-start gap-3 p-5">
        <Orb tone="pink" size="lg">
          <UserPlus size={26} weight="fill" />
        </Orb>
        <h2 className="text-[20px] font-bold">Sign in to add a recipient</h2>
        <p className="text-[15px] text-sub">Save Splashz users by their @handle so sending is one tap.</p>
        {wallet.configured ? (
          <PillButton onClick={wallet.login}>Sign in</PillButton>
        ) : (
          <p className="text-[13px] text-sub">Sign-in isn&apos;t set up on this deployment (NEXT_PUBLIC_PRIVY_APP_ID).</p>
        )}
      </GlassCard>
    );
  }

  return (
    <>
      <div data-rise role="tablist" aria-label="Recipient type" className="grid grid-cols-2 gap-1 rounded-full p-1" style={{ background: "var(--chip-neutral-bg)" }}>
        {(
          [
            ["bank", "Malaysian bank"],
            ["user", "Splashz user"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`rtab-${id}`}
            aria-selected={tab === id}
            aria-controls={`rpanel-${id}`}
            onClick={() => setTab(id)}
            className={cn("min-h-11 rounded-full text-[14px]", tab === id ? "bg-surface font-semibold text-ink" : "font-medium text-sub")}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "user" ? (
        <div id="rpanel-user" role="tabpanel" aria-labelledby="rtab-user" className="flex flex-col gap-4">
          <SplashUserForm address={address} />
        </div>
      ) : (
        <div id="rpanel-bank" role="tabpanel" aria-labelledby="rtab-bank">
          <GlassCard className="flex items-start gap-3 p-4">
            <Orb tone="teal" size="md">
              <Bank size={20} weight="fill" />
            </Orb>
            <span className="flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-[16px] font-semibold">Malaysian bank accounts</span>
                <span className="rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
                  Coming soon
                </span>
              </span>
              <span className="mt-1 block text-[14px] text-sub">
                You&apos;d send stablecoins and a licensed partner pays the account in RM by DuitNow. Not available yet, so there&apos;s nothing to fill in.
              </span>
              <Link href="/cash-out" className="mt-2 inline-flex min-h-11 items-center text-[14px] font-semibold text-teal">
                Cash out to my own Hata or BLOX instead
              </Link>
            </span>
          </GlassCard>
        </div>
      )}
    </>
  );
}
