"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CaretDown, Check } from "@phosphor-icons/react";
import { VS, VS_LABEL, VS_NAME, type Vs } from "@/lib/market";
import { cn } from "@/lib/cn";

/**
 * Currency picker for Market prices: a button with the code (MYR, USD, IDR,
 * SGD, PHP, THB) that drops down a list. Display only: wallet balances stay in
 * ringgit. Escape or a tap outside closes it; arrow keys move through the list.
 */
export function UnitToggle({ value, onChange }: { value: Vs; onChange: (v: Vs) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const options = useRef<Array<HTMLButtonElement | null>>([]);
  const listId = useId();
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    options.current[VS.indexOf(value)]?.focus();
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open, value]);

  function pick(v: Vs) {
    onChange(v);
    setOpen(false);
    button.current?.focus();
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const i = options.current.findIndex((el) => el === document.activeElement);
    const next = (i + (e.key === "ArrowDown" ? 1 : -1) + VS.length) % VS.length;
    options.current[next]?.focus();
  }

  return (
    <div ref={root} className="relative" onKeyDown={onKey}>
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Show prices in ${VS_LABEL[value]}`}
        onClick={() => setOpen((o) => !o)}
        className="press inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold text-ink"
        style={{ background: "var(--chip-neutral-bg)" }}
      >
        {VS_LABEL[value]}
        <CaretDown size={14} weight="bold" aria-hidden="true" className={cn("motion-safe:transition-transform", open && "rotate-180")} />
      </button>
      <AnimatePresence>
        {open ? (
          <motion.div
            id={listId}
            role="listbox"
            aria-label="Show prices in"
            initial={reduce ? false : { opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12 } }}
            transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
            className="absolute right-0 top-[calc(100%+6px)] z-40 w-[216px] origin-top-right rounded-[18px] p-1.5"
            style={{ background: "var(--sheet)", boxShadow: "0 12px 32px rgba(16,24,40,.16), 0 0 0 1px var(--border)" }}
          >
            {VS.map((v, i) => {
              const on = v === value;
              return (
                <button
                  key={v}
                  ref={(el) => {
                    options.current[i] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={on}
                  onClick={() => pick(v)}
                  className={cn("flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2.5 text-left outline-none focus-visible:bg-[var(--surface-2)]", on && "bg-[var(--surface-2)]")}
                >
                  <span className="w-10 text-[14px] font-bold">{VS_LABEL[v]}</span>
                  <span className="min-w-0 flex-1 truncate text-[13px] text-sub">{VS_NAME[v]}</span>
                  {on ? <Check size={16} weight="bold" className="shrink-0" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
