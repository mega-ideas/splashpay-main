"use client";

import { useEffect, useState } from "react";
import { ArrowSquareOut, Copy, Check, X } from "@phosphor-icons/react";
import { androidBrowserIntent, detectInAppBrowser, type InAppBrowser } from "@/lib/in-app-browser";

const DISMISS_KEY = "splashz-inapp-dismissed";

/**
 * Shown at the top of every screen when Splashz is opened inside a social or
 * messaging app's built-in browser, where sign-in and passkeys often fail.
 * Android gets a button that opens the page in the phone's browser; iOS has
 * no such link, so it says where the app's menu puts "open in browser" and
 * offers Copy link. Dismissed for the rest of the visit.
 */
export function InAppBrowserNotice() {
  const [found, setFound] = useState<InAppBrowser | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISS_KEY)) return;
    } catch {
      // Storage blocked: still show it.
    }
    // Reading the user agent needs the browser; set once after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFound(detectInAppBrowser(navigator.userAgent));
  }, []);

  if (!found) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore: it just shows again next page load.
    }
    setFound(null);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const intent = found.platform === "android" ? androidBrowserIntent(location.href) : null;

  return (
    <div className="px-4 pt-[calc(10px+env(safe-area-inset-top))]">
      <section role="note" aria-label="Open in your browser" className="glass p-3.5" style={{ background: "var(--chip-gold-bg)" }}>
        <div className="flex items-start gap-2">
          <p className="flex-1 text-[14px] font-semibold" style={{ color: "var(--gold-text)" }}>
            You&apos;re in an app&apos;s built-in browser
          </p>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Hide this notice"
            className="press -m-2 grid h-11 w-11 shrink-0 place-items-center rounded-full"
            style={{ color: "var(--gold-text)" }}
          >
            <X size={18} weight="bold" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-0.5 text-[13px]" style={{ color: "var(--gold-text)" }}>
          {intent
            ? "Sign-in and passkeys work best in your phone's browser."
            : "Sign-in and passkeys work best in your phone's browser. Tap the app's ··· or share menu, then Open in browser."}
        </p>
        <div className="mt-2.5 flex gap-2">
          {intent ? (
            <a href={intent} className="btn-primary press inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-[14px] font-semibold">
              <ArrowSquareOut size={16} weight="bold" aria-hidden="true" />
              Open in browser
            </a>
          ) : null}
          <button
            type="button"
            onClick={copy}
            className="btn-secondary press inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-[14px] font-semibold"
          >
            {copied ? <Check size={16} weight="bold" aria-hidden="true" /> : <Copy size={16} weight="bold" aria-hidden="true" />}
            {copied ? "Link copied" : "Copy link"}
          </button>
        </div>
      </section>
    </div>
  );
}
