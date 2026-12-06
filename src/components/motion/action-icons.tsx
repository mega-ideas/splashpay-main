"use client";

import Link from "next/link";
import { useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { Orb, type OrbTone } from "@/components/glass/orb";
import { GSAP_EASE } from "@/lib/motion";
import {
  DEPOSIT,
  MORE_CELL,
  MORE_CELLS,
  MORE_DOT_SCALE,
  MORE_HOP,
  MOTION_OK,
  SEND,
  iconEntranceDelay,
  moreDotOffset,
  qrScatter,
  type ActionKind,
} from "./action-motion";

// The four Home "Money actions" icons, drawn inline so their parts can move.
// Each one rests exactly as its markup draws it; motion only ever plays from
// a start state back to that rest, so reduced motion (where nothing runs)
// shows the same icon. Strokes are 24 units on a 256 grid: Phosphor "bold".

type Q = (selector: string) => Element[];

interface Built {
  timeline: gsap.core.Timeline;
  /** Where the Home entrance starts (default: the beginning). */
  entranceFrom?: string;
  /** A calm repeating nudge, started after the timeline completes. */
  idle?: gsap.core.Timeline;
}

function deposit(q: Q): Built {
  const arrow = q('[data-part="arrow"]');
  const tray = q('[data-part="tray"]');
  const timeline = gsap
    .timeline({ paused: true })
    .fromTo(arrow, { y: DEPOSIT.dropFrom }, { y: 0, duration: DEPOSIT.drop, ease: "power2.in" })
    .fromTo(arrow, { opacity: 0 }, { opacity: 1, duration: 0.08, ease: "none" }, 0)
    .to([arrow, tray], { y: DEPOSIT.give, duration: 0.07, ease: "power1.out" })
    .to([arrow, tray], { y: 0, duration: DEPOSIT.settle, ease: GSAP_EASE.signature });
  const idle = gsap
    .timeline({ paused: true, delay: DEPOSIT.idleEvery, repeat: -1, repeatDelay: DEPOSIT.idleEvery })
    .to(arrow, { y: DEPOSIT.idleDip, duration: 0.3, ease: GSAP_EASE.drift, yoyo: true, repeat: 1 });
  return { timeline, idle };
}

function receive(q: Q): Built {
  const parts = q('[data-part="qr"]');
  const timeline = gsap.timeline({ paused: true }).fromTo(
    parts,
    {
      x: (i: number) => qrScatter(i).x,
      y: (i: number) => qrScatter(i).y,
      rotation: (i: number) => qrScatter(i).rotation,
      scale: 0.3,
      opacity: 0,
      transformOrigin: "50% 50%",
    },
    { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1, duration: 0.32, ease: GSAP_EASE.enter, stagger: 0.025 },
  );
  return { timeline };
}

function send(q: Q): Built {
  const plane = q('[data-part="plane"]');
  const timeline = gsap
    .timeline({ paused: true })
    .to(plane, { x: SEND.exit, y: -SEND.exit, duration: SEND.out, ease: "power2.in" })
    .fromTo(
      plane,
      { x: -SEND.exit, y: SEND.exit },
      { x: 0, y: 0, duration: SEND.back, ease: GSAP_EASE.enter, immediateRender: false },
    );
  return { timeline };
}

function more(q: Q): Built {
  const cells = q('[data-part="cell"]');
  const dots = cells.slice(0, 3);
  const last = cells.slice(3);
  gsap.set(cells, { transformOrigin: "50% 50%" });
  const timeline = gsap
    .timeline({ paused: true })
    // Grid to three dots (skipped on the Home entrance, which starts as dots).
    .to(
      dots,
      {
        x: (i: number) => moreDotOffset(i).x,
        y: (i: number) => moreDotOffset(i).y,
        scale: MORE_DOT_SCALE,
        attr: { rx: MORE_CELL.size / 2 },
        duration: 0.14,
        ease: GSAP_EASE.signature,
      },
      0,
    )
    .to(last, { scale: 0, opacity: 0, duration: 0.1, ease: GSAP_EASE.exit }, 0)
    .addLabel("dots")
    // A small hop, left to right.
    .to(dots, {
      y: (i: number) => moreDotOffset(i).y - MORE_HOP,
      duration: 0.08,
      ease: "power2.out",
      yoyo: true,
      yoyoEase: "power2.in",
      repeat: 1,
      stagger: 0.04,
    })
    // Fold into the 2x2 grid; the fourth square grows in.
    .to(dots, { x: 0, y: 0, scale: 1, attr: { rx: MORE_CELL.rx }, duration: 0.24, ease: GSAP_EASE.enter, stagger: 0.02 }, "-=0.05")
    .to(last, { scale: 1, opacity: 1, duration: 0.22, ease: GSAP_EASE.enter }, "<0.06");
  return { timeline, entranceFrom: "dots" };
}

const BUILD: Record<ActionKind, (q: Q) => Built> = { deposit, receive, send, more };

function Glyph({ kind }: { kind: ActionKind }) {
  switch (kind) {
    case "deposit":
      return (
        <>
          <g data-part="arrow">
            <path d="M128 40v104" />
            <path d="M84 100l44 44 44-44" />
          </g>
          <path data-part="tray" d="M40 152v48a8 8 0 0 0 8 8h160a8 8 0 0 0 8-8v-48" />
        </>
      );
    case "receive":
      return (
        <>
          <rect data-part="qr" x="48" y="48" width="64" height="64" rx="8" />
          <rect data-part="qr" x="144" y="48" width="64" height="64" rx="8" />
          <rect data-part="qr" x="48" y="144" width="64" height="64" rx="8" />
          <g fill="currentColor" stroke="none">
            <rect data-part="qr" x="136" y="136" width="24" height="24" rx="4" />
            <rect data-part="qr" x="192" y="136" width="24" height="24" rx="4" />
            <rect data-part="qr" x="164" y="164" width="24" height="24" rx="4" />
            <rect data-part="qr" x="136" y="192" width="24" height="24" rx="4" />
            <rect data-part="qr" x="192" y="192" width="24" height="24" rx="4" />
          </g>
        </>
      );
    case "send":
      return (
        <g data-part="plane">
          <path d="M216 40 40 112l72 32 32 72Z" />
          <path d="m112 144 56-56" />
        </g>
      );
    case "more":
      return (
        <g fill="currentColor" stroke="none">
          {MORE_CELLS.map(([cx, cy]) => (
            <rect
              key={`${cx}-${cy}`}
              data-part="cell"
              x={cx - MORE_CELL.size / 2}
              y={cy - MORE_CELL.size / 2}
              width={MORE_CELL.size}
              height={MORE_CELL.size}
              rx={MORE_CELL.rx}
            />
          ))}
        </g>
      );
  }
}

/**
 * One Home money action: a link with a flat tinted orb and a moving glyph.
 * The glyph plays once on Home (staggered by `index`), and again on mouse
 * hover, keyboard focus or press. The link navigates as normal; the motion
 * never holds it up. Under reduced motion nothing moves at all.
 */
export function MoneyActionLink({
  href,
  label,
  tone: _tone,
  kind,
  index,
}: {
  href: string;
  label: string;
  tone: OrbTone;
  kind: ActionKind;
  index: number;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const main = useRef<gsap.core.Timeline | null>(null);
  const idle = useRef<gsap.core.Timeline | null>(null);

  useGSAP(
    () => {
      const el = svg.current;
      if (!el) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const built = BUILD[kind](gsap.utils.selector(el));
        main.current = built.timeline;
        idle.current = built.idle ?? null;
        if (built.idle) built.timeline.eventCallback("onComplete", () => built.idle?.restart(true));
        built.timeline.seek(built.entranceFrom ?? 0, false);
        gsap.delayedCall(iconEntranceDelay(index), () => built.timeline.play());
        return () => {
          main.current = null;
          idle.current = null;
        };
      });
      return () => mm.revert();
    },
    { scope: svg, dependencies: [kind, index] },
  );

  const replay = () => {
    const tl = main.current;
    if (!tl || tl.isActive()) return;
    idle.current?.pause(0);
    tl.restart();
  };

  return (
    <Link
      href={href}
      className="press flex min-h-11 flex-col items-center gap-2 py-1"
      onPointerDown={replay}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") replay();
      }}
      onFocus={(e) => {
        if (e.currentTarget.matches(":focus-visible")) replay();
      }}
    >
      {/* overflow-hidden: the plane and the arrow enter and leave at the orb's edge. */}
      <Orb tone="action" size="lg" className="overflow-hidden">
        <svg
          ref={svg}
          data-action-icon={kind}
          width={26}
          height={26}
          viewBox="0 0 256 256"
          fill="none"
          stroke="currentColor"
          strokeWidth={24}
          strokeLinecap="round"
          strokeLinejoin="round"
          overflow="visible"
          aria-hidden="true"
          focusable="false"
        >
          <Glyph kind={kind} />
        </svg>
      </Orb>
      <span className="text-[13px] font-semibold">{label}</span>
    </Link>
  );
}
