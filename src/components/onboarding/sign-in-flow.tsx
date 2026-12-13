"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { useLoginWithEmail, useLoginWithOAuth, useLoginWithPasskey, useSignupWithPasskey } from "@privy-io/react-auth";
import { ArrowLeft, EnvelopeSimple, Fingerprint, UserCircle } from "@/components/icons";
import { PillButton } from "@/components/glass/pill-button";
import { publicConfig } from "@/lib/config";

/**
 * Sign-in with our own screens instead of Privy's sheet (14 Dec). Privy calls
 * this whitelabel: the hooks below reach the same backend the sheet does, so
 * the session, the embedded Solana wallet and everything downstream are
 * unchanged - only the UI is ours.
 *
 * This component may only be mounted when Privy is configured. With no app id
 * WalletProvider renders its children outside PrivyProvider, and these hooks
 * throw there; Welcome shows the unavailable notice in that case instead.
 *
 * `useLoginWithEmail` is marked experimental in @privy-io/react-auth 3.52.2.
 * It is the API their own whitelabel guide documents, but the label is theirs
 * and worth knowing before leaning on it.
 */

type Step = { at: "methods" } | { at: "email" } | { at: "code"; email: string };

/** Privy invalidates a code after five wrong tries and makes you send a new one. */
export const MAX_TRIES = 5;

/**
 * Privy's errors are written for us, not for the person reading the screen.
 * Exported so the mapping can be tested without a Privy app id - the flow
 * itself cannot mount without one.
 */
export function signInError(e: unknown, fallback: string) {
  const m = e instanceof Error ? e.message : "";
  if (/rate|too many|limit/i.test(m)) return "Too many tries. Wait a minute and start again.";
  if (/expire/i.test(m)) return "That code has expired. Send a new one.";
  if (/invalid|incorrect|wrong/i.test(m)) return "That code didn't match. Check it and try again.";
  if (/network|fetch|offline/i.test(m)) return "No connection. Check your network and try again.";
  return fallback;
}

export function SignInFlow({ onBrowse, onStep }: { onBrowse: () => void; onStep?: (at: Step["at"]) => void }) {
  const [step, setStep] = useState<Step>({ at: "methods" });

  /** Welcome hides its own 01/02 header once a step takes over the column. */
  function go(next: Step) {
    setStep(next);
    onStep?.(next.at);
  }
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [tries, setTries] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "google" | "passkey">(null);

  const otp = useLoginWithEmail();
  const { initOAuth } = useLoginWithOAuth();
  const { loginWithPasskey } = useLoginWithPasskey();
  const { signupWithPasskey } = useSignupWithPasskey();

  const sending = otp.state.status === "sending-code";
  const checking = otp.state.status === "submitting-code";

  async function send(to: string) {
    setFailed(null);
    try {
      await otp.sendCode({ email: to });
      setTries(0);
      setCode("");
      go({ at: "code", email: to });
    } catch (e) {
      setFailed(signInError(e, "We couldn't send the code. Check the address and try again."));
    }
  }

  async function check() {
    setFailed(null);
    try {
      await otp.loginWithCode({ code });
      // On success Privy flips `authenticated` and the page this sits on
      // replaces itself; there is nothing to do here.
    } catch (e) {
      const n = tries + 1;
      setTries(n);
      setCode("");
      if (n >= MAX_TRIES) {
        setFailed("That code is used up. Send a new one.");
        go({ at: "email" });
        return;
      }
      setFailed(signInError(e, `That code didn't match. ${MAX_TRIES - n} ${MAX_TRIES - n === 1 ? "try" : "tries"} left.`));
    }
  }

  /**
   * Privy's sheet works out on its own whether a passkey exists; these hooks
   * do not. Welcome promises the sign-in is the same whether you are new or
   * returning, so keep that true: offer the existing passkey first, and make
   * one if there is none to offer.
   */
  async function passkey() {
    setFailed(null);
    setBusy("passkey");
    try {
      await loginWithPasskey();
    } catch {
      try {
        await signupWithPasskey();
      } catch (e) {
        setFailed(signInError(e, "That passkey didn't work. Try another way in."));
      }
    } finally {
      setBusy(null);
    }
  }

  async function oauth(provider: "google" | "apple") {
    setFailed(null);
    setBusy("google");
    try {
      // Leaves the page for the provider and comes back; nothing typed here
      // survives, which is why this is only offered from the methods step.
      await initOAuth({ provider });
    } catch (e) {
      setFailed(signInError(e, "That sign-in didn't start. Try another way in."));
      setBusy(null);
    }
  }

  const err = failed ? (
    <p role="alert" className="rounded-2xl px-3 py-2 text-[13px]" style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}>
      {failed}
    </p>
  ) : null;

  if (step.at === "methods") {
    return (
      <div className="flex flex-col gap-2.5">
        {err}
        <PillButton size="lg" onClick={() => void oauth("google")} disabled={busy !== null}>
          <UserCircle size={20} weight="fill" aria-hidden="true" />
          {busy === "google" ? "Opening Google…" : "Continue with Google"}
        </PillButton>
        <p className="my-1 flex items-center gap-3 text-[12.5px] text-sub">
          <span className="h-px flex-1" style={{ background: "var(--line)" }} aria-hidden="true" />
          or continue with
          <span className="h-px flex-1" style={{ background: "var(--line)" }} aria-hidden="true" />
        </p>
        {publicConfig.privyApple ? (
          <PillButton variant="secondary" size="lg" onClick={() => void oauth("apple")} disabled={busy !== null}>
            <UserCircle size={20} aria-hidden="true" />
            Continue with Apple
          </PillButton>
        ) : null}
        <div className="grid grid-cols-2 gap-2.5">
          <PillButton variant="secondary" size="lg" onClick={() => go({ at: "email" })} disabled={busy !== null}>
            <EnvelopeSimple size={20} aria-hidden="true" />
            Email
          </PillButton>
          <PillButton variant="secondary" size="lg" onClick={passkey} disabled={busy !== null}>
            <Fingerprint size={20} aria-hidden="true" />
            {busy === "passkey" ? "Waiting…" : "Passkey"}
          </PillButton>
        </div>
        <button type="button" onClick={onBrowse} className="press min-h-12 rounded-full text-[15.5px] font-semibold" style={{ color: "var(--accent)" }}>
          Explore without an account <span aria-hidden="true">&#8599;</span>
        </button>
      </div>
    );
  }

  const onCode = step.at === "code";
  return (
    <motion.div
      key={step.at}
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}
      className="flex flex-col"
    >
      <button
        type="button"
        onClick={() => {
          setFailed(null);
          go(onCode ? { at: "email" } : { at: "methods" });
        }}
        className="press -ml-1 mb-4 flex min-h-11 items-center gap-1.5 self-start rounded-full pr-3 text-[15.5px] font-semibold"
        style={{ color: "var(--accent)" }}
      >
        <ArrowLeft size={18} weight="bold" aria-hidden="true" />
        Back
      </button>

      <p className="flex items-baseline justify-between text-[11.5px] font-bold uppercase tracking-[0.16em] text-sub">
        <span>Get started</span>
        <span className="tabular tracking-[0.1em]" aria-label="Step 2 of 2">
          02 / 02
        </span>
      </p>
      <h2 className="mt-3 text-[32px] font-bold leading-[1.05] tracking-[-0.035em]">{onCode ? "Your code." : "Your email."}</h2>
      <p className="mt-2 text-[15.5px] text-sub">
        {onCode ? <>We sent a 6-digit code to {step.email}.</> : "We'll send a verification code to sign you in."}
      </p>

      <form
        className="mt-6 flex flex-col gap-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (onCode) void check();
          else void send(email.trim());
        }}
      >
        {err}
        <label className="text-[14px] font-semibold" htmlFor="signin-field">
          {onCode ? "Verification code" : "Email address"}
        </label>
        <input
          id="signin-field"
          // A real address and a real code: this is Privy's live email flow,
          // the same one its own sheet runs. Nothing here is a mock.
          type={onCode ? "text" : "email"}
          inputMode={onCode ? "numeric" : "email"}
          autoComplete={onCode ? "one-time-code" : "email"}
          autoFocus
          required
          maxLength={onCode ? 6 : undefined}
          placeholder={onCode ? "123456" : "you@example.com"}
          value={onCode ? code : email}
          onChange={(e) => (onCode ? setCode(e.target.value.replace(/\D/g, "")) : setEmail(e.target.value))}
          className="min-h-[52px] w-full rounded-[18px] px-4 text-[16px] outline-none"
          style={{ background: "var(--surface)", border: "1px solid var(--line)", color: "var(--text)" }}
        />
        <PillButton size="lg" type="submit" disabled={sending || checking || (onCode ? code.length < 6 : !email.trim())}>
          {sending ? "Sending…" : checking ? "Checking…" : "Continue"}
        </PillButton>
      </form>

      {onCode ? (
        <button
          type="button"
          onClick={() => void send(step.email)}
          disabled={sending}
          className="press mt-2 min-h-11 rounded-full text-[14.5px] font-semibold"
          style={{ color: "var(--accent)" }}
        >
          Send a new code
        </button>
      ) : null}

    </motion.div>
  );
}
