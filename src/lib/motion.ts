// One motion identity for the whole app (Premium): a single signature curve,
// three durations, one entrance pattern. GSAP and Motion both read from here
// so the two libraries never drift apart.

export const EASE = {
  /** Signature curve for on-screen changes. */
  signature: [0.2, 0, 0, 1] as const,
  /** Entrances: fast start, soft landing. */
  enter: [0.05, 0.7, 0.1, 1] as const,
  /** Exits: gentle start, quick departure. */
  exit: [0.3, 0, 1, 1] as const,
};

/** GSAP spellings of the same curves (CustomEase is not needed for these). */
export const GSAP_EASE = {
  signature: "power3.out",
  enter: "expo.out",
  exit: "power2.in",
  drift: "sine.inOut",
};

export const DURATION = {
  quick: 0.16,
  standard: 0.32,
  slow: 0.6,
};

/** Rise-in: 0.6 s, 60 ms stagger, 16 px travel (spec 7a). */
export const RISE = {
  duration: DURATION.slow,
  stagger: 0.06,
  y: 16,
};

/** Sheet spring: heavy element, no overshoot. */
export const SHEET_SPRING = { type: "spring", stiffness: 380, damping: 40, mass: 1 } as const;

/** Paid tick pop: the one place we allow a little overshoot. */
export const POP_SPRING = { type: "spring", stiffness: 420, damping: 18, mass: 0.9 } as const;

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
