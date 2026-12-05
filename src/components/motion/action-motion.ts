// Numbers behind the Home "Money actions" icon motions, kept free of React and
// GSAP so they can be unit-tested. All geometry is in the icons' 256-unit
// viewBox (the same grid Phosphor draws on), so 10 units is about 1 px at 26 px.

export type ActionKind = "deposit" | "receive" | "send" | "more";

/** Motion runs only when the phone allows it; reduced motion keeps icons still. */
export const MOTION_OK = "(prefers-reduced-motion: no-preference)";

/**
 * Entrance on Home: the first icon starts as the actions row begins to rise,
 * then one every 70 ms, left to right.
 */
export const ICON_ENTRANCE = { delay: 0.16, stagger: 0.07 } as const;

export function iconEntranceDelay(index: number): number {
  return ICON_ENTRANCE.delay + index * ICON_ENTRANCE.stagger;
}

/** Deposit: the arrow falls in from above the orb and the tray gives a little. */
export const DEPOSIT = {
  dropFrom: -260,
  drop: 0.22,
  give: 10,
  settle: 0.2,
  /** Idle nudge: a 2 px dip, once every 6 s, after the entrance. */
  idleDip: 22,
  idleEvery: 6,
} as const;

/**
 * Receive: where each QR part starts before it snaps into place
 * (x, y, rotation in degrees). Fixed, not random, so every load looks the same.
 * Order matches the SVG: three finder squares, then five modules.
 */
export const QR_SCATTER = [
  [-70, -60, -90],
  [70, -70, 60],
  [-70, 70, 45],
  [40, -40, -60],
  [90, -30, 90],
  [20, 60, -45],
  [-40, 90, 30],
  [80, 80, -30],
] as const;

export function qrScatter(i: number): { x: number; y: number; rotation: number } {
  const [x, y, rotation] = QR_SCATTER[i] ?? [0, 0, 0];
  return { x, y, rotation };
}

/** Send: the plane leaves past the orb's top-right edge and returns from bottom-left. */
export const SEND = { exit: 300, out: 0.18, back: 0.3 } as const;

/**
 * More: four rounded squares (the 2x2 grid the icon rests as). Before folding
 * they sit as three dots in a row; the fourth square grows in last.
 */
export const MORE_CELL = { size: 70, rx: 20 } as const;
export const MORE_CELLS = [
  [84, 84],
  [172, 84],
  [172, 172],
  [84, 172],
] as const;
/** Dot centres for the first three cells: Phosphor's DotsThree row. */
export const MORE_DOTS = [
  [60, 128],
  [128, 128],
  [196, 128],
] as const;
export const MORE_DOT_SCALE = 40 / MORE_CELL.size;
export const MORE_HOP = 36;

/** Offset that moves cell i from its grid centre to its dot centre. */
export function moreDotOffset(i: number): { x: number; y: number } {
  const cell = MORE_CELLS[i];
  const dot = MORE_DOTS[i];
  if (!cell || !dot) return { x: 0, y: 0 };
  return { x: dot[0] - cell[0], y: dot[1] - cell[1] };
}

/** /more: each section's tiles follow the section's own rise, 30 ms apart. */
export const MORE_TILES = { lead: 0.1, sectionStep: 0.07, stagger: 0.03, duration: 0.34, y: 10 } as const;

export function moreTilesDelay(sectionIndex: number): number {
  return MORE_TILES.lead + (sectionIndex + 1) * MORE_TILES.sectionStep;
}
