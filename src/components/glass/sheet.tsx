"use client";

import { useEffect, useId, useRef } from "react";
import { AnimatePresence, motion, useDragControls, type PanInfo } from "motion/react";
import { EASE, SHEET_SPRING } from "@/lib/motion";

/**
 * Bottom sheet (approve sheet and friends). Spring in, drag the handle down
 * to dismiss, Escape to close, focus moves into the sheet and back out.
 * The page stays visible, dimmed, behind it.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  dismissible = true,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  dismissible?: boolean;
}) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const controls = useDragControls();
  const returnFocus = useRef<HTMLElement | null>(null);
  // Parents often pass a fresh inline onClose each render. Read the latest one
  // through a ref so the open effect runs once per opening: re-running it
  // would steal focus from the sheet's inputs on every keystroke.
  const latest = useRef({ onClose, dismissible });
  useEffect(() => {
    latest.current = { onClose, dismissible };
  });

  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => panel.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && latest.current.dismissible) latest.current.onClose();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      returnFocus.current?.focus?.();
    };
  }, [open]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (dismissible && (info.offset.y > 120 || info.velocity.y > 600)) onClose();
  };

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <motion.div
            className="absolute inset-0"
            style={{ background: "var(--scrim)" }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.32, ease: EASE.signature } }}
            exit={{ opacity: 0, transition: { duration: 0.2, ease: EASE.exit } }}
            onClick={dismissible ? onClose : undefined}
            aria-hidden="true"
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="glass-sheet relative mx-2 mb-2 max-h-[92dvh] w-full max-w-[440px] overflow-y-auto overscroll-contain px-5 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))] outline-none"
            initial={{ y: "100%" }}
            animate={{ y: 0, transition: SHEET_SPRING }}
            exit={{ y: "100%", transition: { duration: 0.24, ease: EASE.exit } }}
            drag={dismissible ? "y" : false}
            dragControls={controls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.6 }}
            onDragEnd={onDragEnd}
          >
            <div
              className="mx-auto mb-3 flex h-6 w-16 cursor-grab touch-none items-center justify-center"
              onPointerDown={(e) => dismissible && controls.start(e)}
              aria-hidden="true"
            >
              <span className="h-[5px] w-10 rounded-full" style={{ background: "var(--line)", boxShadow: "inset 0 0 0 1px var(--line)" }} />
            </div>
            <h2 id={titleId} className="sr-only">
              {title}
            </h2>
            {children}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
