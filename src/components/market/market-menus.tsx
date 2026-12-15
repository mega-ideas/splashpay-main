"use client";

import { useEffect, useRef, useState } from "react";
import { CaretDown, Check } from "@/components/icons";
import { cn } from "@/lib/cn";

/**
 * The two questions a market screen has to answer, as two controls
 * (16 Dec 2026).
 *
 * Which market you are in - spot or perpetuals - is the title, because it is
 * the bigger of the two and it names the screen you are on. Which list you
 * are looking at inside it - everything, Shariah-screened, stablecoins,
 * tokenized stocks - is a chip up in the header beside Activity and Zeke.
 *
 * They are kept apart on purpose. Tokenized stocks reads like a third mode
 * and is not one: it is a list that exists under both spot and perpetuals,
 * and folding it into the mode menu would mean the same thing appearing in
 * two places and meaning something different in each.
 */

function useCloseAway(open: boolean, close: () => void) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open, close]);
  return root;
}

export interface MenuOption<T extends string> {
  id: T;
  label: string;
  hint: string;
  /** Not built yet: shown so the shape is honest, but it cannot be picked. */
  soon?: boolean;
}

function Menu<T extends string>({
  options,
  value,
  onChange,
  close,
  label,
}: {
  options: readonly MenuOption<T>[];
  value: T;
  onChange: (v: T) => void;
  close: () => void;
  label: string;
}) {
  return (
    <div
      role="listbox"
      aria-label={label}
      // Opaque, not glass: this opens over a dense list of prices, and a
      // translucent panel puts two sets of numbers in the same place.
      className="w-[232px] overflow-hidden rounded-[18px] p-1 shadow-lg"
      style={{ background: "var(--surface-2)", border: "1px solid var(--line)" }}
    >
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="option"
            aria-selected={on}
            aria-disabled={o.soon || undefined}
            disabled={o.soon}
            onClick={() => {
              if (o.soon) return;
              onChange(o.id);
              close();
            }}
            className={cn(
              "press flex min-h-[52px] w-full items-center gap-2 rounded-2xl px-3 text-left disabled:opacity-55",
              on && "bg-[var(--chip-teal-bg)]",
            )}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-ink">
                {o.label}
                {o.soon ? <span className="ml-1.5 text-[12px] font-medium text-sub">Coming next</span> : null}
              </span>
              <span className="block truncate text-[12.5px] text-sub">{o.hint}</span>
            </span>
            {on ? <Check size={17} weight="bold" className="shrink-0 text-ink" aria-hidden="true" /> : null}
          </button>
        );
      })}
    </div>
  );
}

/** The title: which market you are in, and the way to change it. */
export function ModeTitle<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly MenuOption<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useCloseAway(open, () => setOpen(false));
  const current = options.find((o) => o.id === value) ?? options[0]!;

  return (
    // min-w-0 all the way down, or the label cannot shrink inside the header's
    // flex row and the title is cut off rather than ellipsised at 320 px.
    <div ref={root} className="relative min-w-0">
      {/* The heading IS the control: the screen's name and the way to change
          it are one thing, so there is no second copy of the title hidden for
          screen readers to fall out of step with. */}
      <h1 className="min-w-0">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          // Named by its own text, not an aria-label: the label would become
          // the heading's accessible name too, so the page would announce
          // itself as "Which market: Market". aria-haspopup already says a
          // menu opens.
          onClick={() => setOpen((o) => !o)}
          className="press -ml-1 flex min-h-11 min-w-0 items-center gap-1 rounded-full px-1"
        >
          <span className="display truncate text-[30px] leading-none tracking-[-0.03em]">{current.label}</span>
          <CaretDown size={18} weight="bold" aria-hidden="true" className="mt-1 shrink-0 text-sub" />
        </button>
      </h1>
      {open ? (
        <div className="absolute left-0 top-full z-30 mt-1">
          <Menu options={options} value={value} onChange={onChange} close={() => setOpen(false)} label="Which market" />
        </div>
      ) : null}
    </div>
  );
}

/** The chip: which list inside that market, beside Activity and Zeke. */
export function ListChip<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly MenuOption<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useCloseAway(open, () => setOpen(false));
  const current = options.find((o) => o.id === value) ?? options[0]!;

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Which list: ${current.label}`}
        onClick={() => setOpen((o) => !o)}
        className="press flex min-h-11 items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-ink"
        style={{ background: "var(--surface)" }}
      >
        {current.label}
        <CaretDown size={13} weight="bold" aria-hidden="true" className="text-sub" />
      </button>
      {open ? (
        <div className="absolute right-0 top-full z-30 mt-1">
          <Menu options={options} value={value} onChange={onChange} close={() => setOpen(false)} label="Which list" />
        </div>
      ) : null}
    </div>
  );
}
