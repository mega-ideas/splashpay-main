"use client";

import { useState } from "react";
import { At } from "@phosphor-icons/react";
import { PillButton } from "@/components/glass/pill-button";
import { Sheet } from "@/components/glass/sheet";
import { proofJson, useWalletProof } from "@/lib/client/wallet-proof";
import { DISPLAY_NAME_MAX, checkDisplayName } from "@/lib/display-name";
import { checkHandle, normalizeHandle } from "@/lib/handles";
import { WALLET_PROOF_HEADER } from "@/lib/wallet-proof";
import { cn } from "@/lib/cn";

// Two small sheets on Me: claim your @handle (same endpoint and rules as the
// Send screen's) and edit your display name. Both ask the wallet to sign the
// "this is my wallet" message once; no money moves.

/** PATCH with the wallet proof header. Throws the server's message on error. */
async function patchJson<T>(url: string, proof: string, body: unknown): Promise<T> {
  const r = await fetch(url, {
    method: "PATCH",
    headers: { "content-type": "application/json", [WALLET_PROOF_HEADER]: proof },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(data.error ?? `Request failed (${r.status})`);
  return data;
}

export function HandleSheet({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const getProof = useWalletProof();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const check = value ? checkHandle(value) : null;

  async function claim() {
    if (!check?.ok) return;
    setBusy(true);
    setError(null);
    try {
      const proof = await getProof();
      await proofJson("/api/me/handle", proof, { handle: check.handle });
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that handle.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Choose your @handle">
      <label className="glass flex items-center gap-2 rounded-2xl px-4" style={{ borderRadius: 18 }}>
        <At size={20} className="text-sub" aria-hidden="true" />
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(normalizeHandle(e.target.value))}
          placeholder="yourname"
          aria-label="Handle"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="min-h-14 flex-1 bg-transparent text-[18px] outline-none"
        />
      </label>
      <p className={cn("mt-2 px-1 text-[13px]", check && !check.ok ? "text-red" : "text-sub")}>
        {check && !check.ok ? check.reason : "3 to 20 letters, numbers or _. You sign once to prove it's your wallet; no money moves."}
      </p>
      {error ? (
        <p role="alert" className="mt-2 px-1 text-[13px] font-semibold text-red">
          {error}
        </p>
      ) : null}
      <PillButton size="lg" className="mt-4" disabled={!check?.ok || busy} onClick={claim}>
        {busy ? "Saving…" : check?.ok ? `Claim @${check.handle}` : "Claim"}
      </PillButton>
    </Sheet>
  );
}

export function NameSheet({ open, current, onClose, onSaved }: { open: boolean; current: string | null; onClose: () => void; onSaved: () => void }) {
  const getProof = useWalletProof();
  const [value, setValue] = useState(current ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const check = checkDisplayName(value);
  const unchanged = check.ok && check.name === current;

  function close() {
    setValue(current ?? "");
    setError(null);
    onClose();
  }

  async function save() {
    if (!check.ok) return;
    setBusy(true);
    setError(null);
    try {
      const proof = await getProof();
      await patchJson("/api/me", proof, { displayName: check.name });
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save your name.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={close} title="Your name">
      <input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={DISPLAY_NAME_MAX * 2}
        placeholder="Your name"
        aria-label="Your name"
        autoComplete="name"
        className="glass min-h-14 w-full rounded-2xl bg-transparent px-4 text-[18px] outline-none"
        style={{ borderRadius: 18 }}
      />
      <p className={cn("mt-2 px-1 text-[13px]", value && !check.ok ? "text-red" : "text-sub")}>
        {value && !check.ok ? check.reason : `Up to ${DISPLAY_NAME_MAX} characters, shown above your @handle. You sign once to prove it's your wallet; no money moves.`}
      </p>
      {error ? (
        <p role="alert" className="mt-2 px-1 text-[13px] font-semibold text-red">
          {error}
        </p>
      ) : null}
      <PillButton size="lg" className="mt-4" disabled={!check.ok || unchanged || busy} onClick={save}>
        {busy ? "Saving…" : "Save name"}
      </PillButton>
    </Sheet>
  );
}
