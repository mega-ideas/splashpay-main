"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Sparkle } from "@/components/icons";
import { zekeHref } from "@/lib/zeke/context";

/**
 * The floating Ask Zeke button (D47): off by default, turned on in Profile.
 *
 * The header already carries a Zeke button on every screen, so this one is a
 * preference, not a feature — some people want it in thumb reach, most do
 * not. It is kept on the device rather than the account, the same way Home's
 * widget choices are: there is nothing to reconcile across devices, and a
 * phone and a laptop can reasonably want different answers.
 */

const KEY = "splashz-floating-zeke";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    // Storage off (private mode): the button stays off, which is the default.
    return false;
  }
}

/** Turns the floating button on or off, everywhere on screen at once. */
export function setFloatingZeke(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* storage off: the switch still moves, it just won't outlive the visit */
  }
  listeners.forEach((l) => l());
}

export function useFloatingZeke(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    // Server render: off, so nothing pops in and out during hydration.
    () => false,
  );
}

/**
 * Screens that never show it, whatever the setting:
 *
 * - /zeke, because a button that opens the screen you are on is clutter;
 * - /scan, whose camera is full-bleed and dark in both themes — a floating
 *   accent circle over a live viewfinder is exactly where the shutter and
 *   the QR frame need to be;
 * - /welcome, where there is no wallet yet and nothing for Zeke to answer about.
 */
function hiddenOn(pathname: string): boolean {
  return pathname === "/zeke" || pathname.startsWith("/zeke/") || pathname === "/scan" || pathname.startsWith("/scan/") || pathname === "/welcome";
}

export function FloatingZeke() {
  const on = useFloatingZeke();
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  if (!on || hiddenOn(pathname)) return null;
  return (
    <Link
      href={zekeHref(pathname)}
      onClick={(e) => {
        // Same as the header button: screens keep their filters in the address
        // with replaceState, so read the live query string at tap time.
        const search = window.location.search;
        if (!search || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        router.push(zekeHref(`${pathname}${search}`));
      }}
      aria-label="Ask Zeke"
      // Clear of the floating nav pill on tab screens; on pushed screens it
      // simply sits a little higher than it needs to, which is steadier than
      // moving between routes.
      className="group fixed right-4 z-30 grid h-14 w-14 place-items-center rounded-full"
      style={{ bottom: "calc(104px + env(safe-area-inset-bottom))", background: "var(--accent)", color: "var(--accent-text)", boxShadow: "var(--shadow)" }}
    >
      <Sparkle size={24} weight="fill" className="transition-transform duration-150 group-active:scale-90" aria-hidden="true" />
    </Link>
  );
}
