"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CaretDown, Check, MagnifyingGlass, X } from "@/components/icons";
import type { CoinFilter, Segment } from "@/lib/market";
import { cn } from "@/lib/cn";

/**
 * The two controls above the coin list.
 *
 * `ListPicker` replaced a row of segment tabs AND a row of filter chips. Two
 * rows of controls above a list that is the whole point of the screen is two
 * rows the list does not get, and on a phone they pushed the first coin below
 * the fold. One picker beside the currency does the same job in one line.
 *
 * `FloatingSearch` is an icon until it is wanted. Search on this screen is a
 * glance - you know the coin's name and want to jump to it - so a permanent
 * field earns its space only for the few seconds it is in use.
 */

/** One row in the picker. A view is a segment and, for Coins, which coins. */
export interface ListView {
  id: string;
  label: string;
  /** The long name in the dropdown, under the label. */
  name: string;
  segment: Segment;
  filter: CoinFilter;
}

/**
 * All is first and is the default: every coin on Hata and Luno, unfiltered.
 * Shariah is the same list narrowed to coins with an SC ruling - it is a
 * filter, not a different market, which is why it sits here beside the lists
 * rather than in a second row of chips.
 */
export function views({ stocks, shariah }: { stocks: boolean; shariah: boolean }): ListView[] {
  const out: ListView[] = [{ id: "all", label: "All", name: "Every coin on Hata and Luno", segment: "top", filter: "all" }];
  if (shariah) out.push({ id: "shariah", label: "Shariah", name: "Coins with an SC Shariah ruling", segment: "top", filter: "shariah" });
  out.push({ id: "stable", label: "Stable", name: "Stablecoins", segment: "stable", filter: "all" });
  if (stocks) out.push({ id: "stocks", label: "Stocks", name: "Tokenized US stocks", segment: "stocks", filter: "all" });
  return out;
}

/** Which view the screen is showing, from its segment and filter. */
export function viewOf(list: ListView[], segment: Segment, filter: CoinFilter): ListView {
  return list.find((v) => v.segment === segment && (segment !== "top" || v.filter === filter)) ?? list[0]!;
}

export function ListPicker({ value, options, onChange }: { value: ListView; options: ListView[]; onChange: (v: ListView) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Which list: ${value.label}`}
        className="btn-secondary press flex min-h-11 items-center gap-1 rounded-full px-3 text-[14px] font-bold"
      >
        {value.label}
        <CaretDown size={14} weight="bold" aria-hidden="true" />
      </button>
      <AnimatePresence>
        {open ? (
          <motion.div
            role="listbox"
            aria-label="Which list"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="glass absolute right-0 top-[calc(100%+6px)] z-50 flex w-[232px] flex-col gap-0.5 p-1.5"
            style={{ borderRadius: 18 }}
          >
            {options.map((o) => {
              const on = o.id === value.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  role="option"
                  aria-selected={on}
                  onClick={() => {
                    onChange(o);
                    setOpen(false);
                  }}
                  className={cn("press flex min-h-11 items-center gap-2.5 rounded-xl px-2.5 text-left", on && "font-semibold")}
                  style={on ? { background: "var(--accent-soft)" } : undefined}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-bold">{o.label}</span>
                    <span className="block truncate text-[12px] text-sub">{o.name}</span>
                  </span>
                  {on ? <Check size={16} weight="bold" className="shrink-0 text-accent" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/**
 * A round button that grows into a search field, and shrinks back.
 *
 * It closes itself when the field is empty and you scroll, tap away or press
 * Escape, so it never sits open over the list you came to read. With text in
 * it, scrolling leaves it alone: scrolling the results of a search is the
 * normal thing to do next, and collapsing then would throw the search away.
 */
export function FloatingSearch({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const reduce = useReducedMotion();
  const empty = value.trim().length === 0;

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node) && empty) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      onChange("");
      setOpen(false);
    };
    // Scrolling with nothing typed means you went back to browsing.
    const scrolled = () => {
      if (empty) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", scrolled, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", scrolled);
    };
  }, [open, empty, onChange]);

  return (
    <div ref={root} className="pointer-events-none sticky top-2 z-30 flex justify-end lg:hidden">
      <motion.div
        layout={!reduce}
        transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }}
        className="glass pointer-events-auto flex items-center gap-2 overflow-hidden"
        style={{ borderRadius: 999, width: open ? "100%" : 48, height: 48, boxShadow: "var(--shadow)" }}
      >
        <button
          type="button"
          onClick={() => (open ? (onChange(""), setOpen(false)) : setOpen(true))}
          aria-label={open ? "Close search" : label}
          aria-expanded={open}
          className="press grid h-12 w-12 shrink-0 place-items-center rounded-full"
        >
          {open ? <X size={19} weight="bold" /> : <MagnifyingGlass size={20} />}
        </button>
        {open ? (
          <input
            ref={input}
            type="search"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={label}
            aria-label={label}
            autoComplete="off"
            className="min-h-12 min-w-0 flex-1 bg-transparent pr-4 text-[16px] outline-none placeholder:text-sub"
          />
        ) : null}
      </motion.div>
    </div>
  );
}
