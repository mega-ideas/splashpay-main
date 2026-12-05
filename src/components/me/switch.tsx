"use client";

import { cn } from "@/lib/cn";

/** On/off switch. 52×32 visual, 44px+ touch target, tokens only. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="press grid min-h-11 min-w-14 shrink-0 place-items-center disabled:opacity-45"
    >
      <span
        className="relative block h-8 w-[52px] rounded-full border"
        style={{ background: checked ? "var(--btn-primary)" : "var(--chip-neutral-bg)", borderColor: checked ? "var(--btn-primary)" : "var(--border)" }}
      >
        <span
          className={cn("absolute top-[2px] block h-[26px] w-[26px] rounded-full border motion-safe:transition-[left] motion-safe:duration-200", checked ? "left-[22px]" : "left-[2px]")}
          style={{ background: "var(--surface)", borderColor: "var(--border)" }}
        />
      </span>
    </button>
  );
}
