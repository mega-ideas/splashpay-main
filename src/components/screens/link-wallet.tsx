"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowSquareOut, Bank, CaretRight, CheckCircle, LinkSimple, ShieldCheck, Signature, Wallet, WarningCircle } from "@/components/icons";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { SuccessTick } from "@/components/pay/success-tick";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useJson } from "@/lib/client/hooks";
import { cachedWalletProof, proofJson, useWalletProof } from "@/lib/client/wallet-proof";
import { LINK_CODE_RE, linkMessage, phantomBrowseLink } from "@/lib/link-wallet";
import { EASE } from "@/lib/motion";
import { cn } from "@/lib/cn";
import { ArtHero } from "@/components/blueprint/blueprint-art";

// Link your own wallet (spec 5.3). Two halves:
//  - In Splash: ask for a one-time code, then open this page inside Phantom.
//  - Inside Phantom (?code=…): connect, sign the link message, done.
// Signing a message proves the wallet is yours; it can't move money.

interface PhantomProvider {
  isPhantom?: boolean;
  connect: () => Promise<{ publicKey: { toString(): string } }>;
  signMessage: (message: Uint8Array, display?: "utf8" | "hex") => Promise<{ signature: Uint8Array }>;
}

function phantom(): PhantomProvider | null {
  if (typeof window === "undefined") return null;
  const p = (window as unknown as { phantom?: { solana?: PhantomProvider } }).phantom?.solana;
  return p?.isPhantom ? p : null;
}

function bytesToBase64(b: Uint8Array): string {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
}

const noSubscribe = () => () => {};

/** The injected Phantom provider, read after hydration (null on the server). */
function usePhantom(): PhantomProvider | null {
  return useSyncExternalStore(noSubscribe, phantom, () => null);
}

type LinkedItem = { address: string; kind: string };

async function fetchLinked(proof: string): Promise<LinkedItem[]> {
  const r = await proofJson<{ items: LinkedItem[] }>("/api/wallets", proof);
  return r.items;
}

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

interface LinkStatus {
  account: string;
  expiresAt: string;
  status: "open" | "used" | "expired";
  linked: string | null;
}

/** `done`: where Done goes (Splashz side only; inside the wallet's browser the note says to close it). */
function Linked({ address, note, done }: { address: string; note: string; done?: string }) {
  return (
    <GlassCard strong className="flex flex-col items-center gap-3 p-6 text-center">
      <SuccessTick tone="violet" />
      <h2 className="mt-2 text-[22px] font-bold tracking-tight">Wallet linked</h2>
      <p className="text-[15px] text-sub">
        <span className="tabular font-mono text-ink">{short(address)}</span> is now linked to your Splashz account.
      </p>
      <p className="text-[14px] text-sub">{note}</p>
      {done ? (
        <PillLink href={done} size="lg" className="mt-2">
          Done
        </PillLink>
      ) : null}
    </GlassCard>
  );
}

function Problem({ text }: { text: string }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-2xl px-3 py-2.5 text-[14px] font-semibold" style={{ background: "var(--chip-red-bg)", color: "var(--red-text)" }}>
      <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0" />
      {text}
    </p>
  );
}

/** Runs inside the wallet's own browser: connect, sign, done. */
function SignHere({ code }: { code: string }) {
  const { data, error } = useJson<LinkStatus>(`/api/wallets/link/${code}`);
  const [address, setAddress] = useState<string | null>(null);
  const [busy, setBusy] = useState<"connect" | "sign" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [linked, setLinked] = useState<string | null>(null);
  const provider = usePhantom();

  async function connect() {
    if (!provider) return;
    setBusy("connect");
    setProblem(null);
    try {
      const r = await provider.connect();
      setAddress(r.publicKey.toString());
    } catch {
      setProblem("Phantom didn't connect. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function sign() {
    if (!provider || !address || !data) return;
    setBusy("sign");
    setProblem(null);
    try {
      const issuedAt = new Date().toISOString();
      const message = linkMessage({ address, account: data.account, nonce: code, issuedAt });
      const { signature } = await provider.signMessage(new TextEncoder().encode(message), "utf8");
      const r = await fetch(`/api/wallets/link/${code}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address, issuedAt, signature: bytesToBase64(signature), kind: "phantom" }),
      });
      const body = (await r.json().catch(() => ({}))) as { error?: string; address?: string };
      if (!r.ok) throw new Error(body.error ?? "Couldn't link that wallet.");
      setLinked(address);
    } catch (e) {
      setProblem(e instanceof Error && e.message ? e.message : "Couldn't link that wallet.");
    } finally {
      setBusy(null);
    }
  }

  if (linked) return <Linked address={linked} note="You can close this and go back to Splashz. Money you send from this wallet needs no questions." />;
  if (error && !data) return <Problem text={error} />;
  if (!data) return <div className="h-40 animate-pulse rounded-[28px]" style={{ background: "var(--chip-neutral-bg)" }} />;
  if (data.status === "used") return <Problem text="This link was already used. Start again in Splashz if you want to link another wallet." />;
  if (data.status === "expired") return <Problem text="This link has expired. Start again in Splashz: links last 10 minutes." />;

  const message = address ? linkMessage({ address, account: data.account, nonce: code, issuedAt: "<now>" }) : null;
  return (
    <>
      <GlassCard strong className="p-5">
        <div className="flex items-center gap-3">
          <Orb tone="violet" size="lg">
            <LinkSimple size={26} weight="bold" />
          </Orb>
          <div className="min-w-0">
            <p className="text-[13px] text-sub">Link to Splashz account</p>
            <p className="tabular truncate font-mono text-[17px] font-semibold">{short(data.account)}</p>
          </div>
        </div>
        <ol className="mt-4 flex flex-col gap-2 text-[14px]">
          <Step n={1} done={Boolean(address)} text={address ? `Connected ${short(address)}` : "Connect the wallet you want to link"} />
          <Step n={2} done={false} text="Sign a message that names your Splashz account" />
        </ol>
        <AnimatePresence initial={false}>
          {message ? (
            <motion.pre
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1, transition: { duration: 0.32, ease: EASE.signature } }}
              className="mt-3 overflow-hidden whitespace-pre-wrap break-all rounded-2xl p-3 font-mono text-[12px] text-sub"
              style={{ background: "var(--chip-neutral-bg)" }}
              aria-label="Message you'll sign"
            >
              {message}
            </motion.pre>
          ) : null}
        </AnimatePresence>
        <div className="mt-4">
          {!provider ? (
            <PillButton size="lg" onClick={() => (window.location.href = phantomBrowseLink(window.location.href, window.location.origin))}>
              <ArrowSquareOut size={20} weight="bold" /> Open in Phantom
            </PillButton>
          ) : !address ? (
            <PillButton size="lg" onClick={connect} disabled={busy !== null}>
              <Wallet size={20} weight="bold" /> {busy === "connect" ? "Connecting…" : "Connect Phantom"}
            </PillButton>
          ) : (
            <PillButton size="lg" onClick={sign} disabled={busy !== null}>
              <Signature size={20} weight="bold" /> {busy === "sign" ? "Waiting for Phantom…" : "Sign to link"}
            </PillButton>
          )}
        </div>
      </GlassCard>
      {problem ? <Problem text={problem} /> : null}
      <SafetyNote />
    </>
  );
}

function Step({ n, done, text }: { n: number; done: boolean; text: string }) {
  return (
    <li className="flex items-center gap-3">
      <span
        className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-bold transition-colors")}
        style={{ background: done ? "var(--chip-green-bg)" : "var(--chip-neutral-bg)", color: done ? "var(--green-text)" : undefined }}
      >
        {done ? <CheckCircle size={18} weight="fill" /> : n}
      </span>
      <span className={done ? "font-semibold" : undefined}>{text}</span>
    </li>
  );
}

function SafetyNote() {
  return (
    <GlassCard className="flex items-start gap-3 p-4">
      <ShieldCheck size={22} weight="fill" className="mt-0.5 shrink-0 text-teal" />
      <p className="text-[13px] text-sub">
        Linking proves the wallet is yours, so money you add from it needs no questions. Signing a message can&apos;t move money, and Splashz never holds your money.
      </p>
    </GlassCard>
  );
}

/** Wallets you can link today. Others aren't listed until they work (round 1). */
const WALLETS: Array<{ id: "phantom" | "metamask" | "binance_web3"; name: string; tone: OrbTone; ready: boolean }> = [{ id: "phantom", name: "Phantom", tone: "violet", ready: true }];

/** In Splash: pick a wallet, get a one-time code, open it in the wallet. */
function StartLink() {
  const wallet = useSplashWallet();
  const router = useRouter();
  const getProof = useWalletProof();
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const address = wallet.authenticated ? wallet.address : null;
  const poll = useJson<LinkStatus>(code ? `/api/wallets/link/${code}` : null, { refreshMs: 3_000 });
  const [linkedList, setLinkedList] = useState<LinkedItem[] | null>(null);
  const hasPhantom = usePhantom() !== null;

  // Show already-linked wallets when a wallet proof is at hand (no extra signing prompt).
  useEffect(() => {
    const proof = cachedWalletProof(address);
    if (!proof) return;
    let live = true;
    fetchLinked(proof)
      .then((items) => live && setLinkedList(items))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [address]);

  async function start() {
    setBusy(true);
    setProblem(null);
    try {
      const proof = await getProof();
      const r = await proofJson<{ code: string }>("/api/wallets/link", proof, {});
      fetchLinked(proof)
        .then(setLinkedList)
        .catch(() => undefined);
      // Phantom's extension is right here (desktop): sign in this tab.
      if (hasPhantom) {
        router.push(`/add/link?code=${r.code}`);
        return;
      }
      setCode(r.code);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Couldn't start linking.");
    } finally {
      setBusy(false);
    }
  }

  if (!address) {
    return (
      <GlassCard strong className="p-5">
        <ArtHero name="transfer" className="mb-3" />
        <p className="text-[17px] font-semibold">Sign in to link a wallet</p>
        {wallet.configured ? (
          <PillButton className="mt-3" onClick={wallet.login}>
            Sign in
          </PillButton>
        ) : (
          <p className="mt-3 rounded-2xl px-3 py-2 text-[13px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
            Sign-in isn&apos;t available right now. Try again in a few minutes.
          </p>
        )}
      </GlassCard>
    );
  }

  if (poll.data?.status === "used" && poll.data.linked) {
    return <Linked address={poll.data.linked} note="Send from it any time: those deposits won't ask where they came from." done="/add" />;
  }

  const link = code && typeof window !== "undefined" ? phantomBrowseLink(`${window.location.origin}/add/link?code=${code}`, window.location.origin) : null;

  return (
    <>
      <GlassCard strong className="p-5">
        <p className="text-[17px] font-semibold">Link a wallet you own</p>
        <p className="mt-1 text-[14px] text-sub">Then money you send from it to Splashz is ready as soon as the check clears.</p>
      </GlassCard>

      <section aria-labelledby="wallets-h" data-rise>
        <h2 id="wallets-h" className="mb-2 px-1 text-[13px] font-semibold text-sub">
          Choose your wallet
        </h2>
        <GlassCard rise={false} className="px-4">
          <ul>
            {WALLETS.map((w, i) => {
              const linked = linkedList?.find((l) => l.kind === w.id) ?? null;
              return (
              <li key={w.id} className={cn(i > 0 && "border-t border-line")}>
                <button
                  type="button"
                  disabled={!w.ready || busy}
                  onClick={start}
                  aria-label={w.ready ? `Link ${w.name}${linked ? `, linked ··${linked.address.slice(-4)}` : ""}` : `${w.name}, coming soon`}
                  className="press flex min-h-[68px] w-full items-center gap-3 py-3 text-left disabled:cursor-default"
                >
                  <Orb tone={w.tone} size="md">
                    <Wallet size={20} weight="fill" />
                  </Orb>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-semibold">{w.name}</span>
                    <span className="block text-[13px] text-sub">{w.ready ? (busy ? "Getting a one-time code…" : "Solana · sign a message") : "Same steps, coming soon"}</span>
                  </span>
                  {linked ? (
                    <span className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "var(--chip-green-bg)", color: "var(--green-text)" }}>
                      Linked ··{linked.address.slice(-4)}
                    </span>
                  ) : w.ready ? null : (
                    <span className="rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "var(--chip-neutral-bg)" }}>
                      Coming soon
                    </span>
                  )}
                </button>
              </li>
              );
            })}
          </ul>
        </GlassCard>
      </section>

      <ExchangeNote />

      <AnimatePresence>
        {code ? (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, ease: EASE.enter }}>
            <GlassCard rise={false} strong className="p-5">
              <p className="text-[17px] font-semibold">Now open Phantom</p>
              <p className="mt-1 text-[14px] text-sub">Phantom opens this page in its own browser. Connect and sign there, then come back.</p>
              {link ? (
                <a href={link} className="btn-primary press mt-4 flex min-h-14 items-center justify-center gap-2 rounded-full text-[17px] font-semibold">
                  <ArrowSquareOut size={20} weight="bold" /> Open in Phantom
                </a>
              ) : null}
              <p className="mt-3 flex items-center gap-2 text-[13px] text-sub" aria-live="polite">
                <span className="relative grid h-2 w-2 place-items-center" aria-hidden="true">
                  <span className="dot-breathe absolute h-2 w-2 rounded-full" style={{ background: "var(--gold-text)" }} />
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--gold-text)" }} />
                </span>
                {poll.data?.status === "expired" ? "That code expired. Tap Phantom again." : "Waiting for Phantom · the code lasts 10 minutes"}
              </p>
            </GlassCard>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {problem ? <Problem text={problem} /> : null}

      {linkedList?.length ? <LinkedList items={linkedList} /> : null}

      <SafetyNote />
    </>
  );
}

/** Exchange withdrawals can't be linked: point to the Hata and BLOX guides instead. */
function ExchangeNote() {
  const guide = "press flex min-h-11 items-center gap-1 text-[14px] font-semibold text-teal";
  return (
    <section data-rise aria-labelledby="exchange-h">
      <GlassCard rise={false} className="flex items-start gap-3 p-4">
        <Orb tone="gold" size="md">
          <Bank size={20} weight="fill" />
        </Orb>
        <div className="min-w-0 flex-1">
          <h2 id="exchange-h" className="text-[16px] font-semibold">
            Sending from an exchange account?
          </h2>
          <p className="mt-1 text-[13px] text-sub">
            Exchanges send from shared addresses, so nobody can prove it&apos;s yours. Tell us which one when it lands and we check the deposit before Splashz uses it.
          </p>
          <div className="mt-1 flex flex-wrap gap-x-4">
            <Link href="/add?guide=hata" className={guide}>
              Hata guide <CaretRight size={14} weight="bold" aria-hidden="true" />
            </Link>
            <Link href="/add?guide=blox" className={guide}>
              BLOX guide <CaretRight size={14} weight="bold" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </GlassCard>
    </section>
  );
}

function LinkedList({ items: list }: { items: LinkedItem[] }) {
  return (
    <section data-rise aria-labelledby="linked-h">
      <h2 id="linked-h" className="mb-2 px-1 text-[13px] font-semibold text-sub">
        Linked wallets
      </h2>
      <GlassCard rise={false} className="px-4 py-1">
        <ul>
          {list.map((w, i) => (
            <li key={w.address} className={cn("flex items-center gap-3 py-3", i > 0 && "border-t border-line")}>
              <Orb tone="violet" size="sm">
                <Wallet size={16} weight="fill" />
              </Orb>
              <span className="tabular flex-1 font-mono text-[14px]">{short(w.address)}</span>
              <span className="text-[13px] capitalize text-sub">{w.kind.replace("_", " ")}</span>
            </li>
          ))}
        </ul>
      </GlassCard>
    </section>
  );
}

export function LinkWallet() {
  const params = useSearchParams();
  const code = params.get("code");
  if (code !== null) {
    return LINK_CODE_RE.test(code) ? <SignHere code={code} /> : <Problem text="That link isn't valid. Start again in Splashz." />;
  }
  return <StartLink />;
}
