"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ShareNetwork } from "@phosphor-icons/react";
import { PillButton } from "@/components/glass/pill-button";

type Variant = "primary" | "secondary";

/**
 * Share a link with the phone's share sheet (Web Share). Where there isn't
 * one, the link is copied and the button says so. Nothing is sent anywhere by
 * Splash: the person picks where it goes.
 */
export function ShareLinkButton({
  url,
  title,
  text,
  label,
  variant = "secondary",
  size = "md",
  className,
}: {
  url: string;
  title: string;
  text?: string;
  label: string;
  variant?: Variant;
  size?: "md" | "lg";
  className?: string;
}) {
  const [note, setNote] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  function say(t: string) {
    setNote(t);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setNote(null), 2500);
  }

  async function share() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (e) {
        // They closed the share sheet: nothing to do.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      say("Link copied");
    } catch {
      say(url);
    }
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <PillButton variant={variant} size={size} onClick={share} className={className}>
        {note === "Link copied" ? <Check size={18} weight="bold" /> : <ShareNetwork size={18} weight="bold" />}
        {label}
      </PillButton>
      <span role="status" aria-live="polite" className="min-h-[18px] break-all text-center text-[13px] text-sub">
        {note}
      </span>
    </div>
  );
}
