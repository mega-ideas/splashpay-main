// The Splashz app icon: a white drop on the Clean accent. Used for the
// home-screen icon (iOS "Add to Home Screen"), the web manifest and the
// favicon. Image files can't read CSS variables, so the Clean theme's accent
// is written out here (spec 7a: --accent #2463EB, dark --accent #4C8DFF).

export const ICON_COLORS = {
  from: "#4c8dff",
  to: "#2463eb",
  drop: "#ffffff",
} as const;

export type AppIconSpec = {
  /** Square edge in pixels. */
  size: number;
  /**
   * Maskable icons are cropped to a circle by Android launchers, so the drop
   * sits inside the central 80% safe zone. iOS crops its own rounded square,
   * so its icon is full bleed with no transparency.
   */
  maskable: boolean;
};

/** Every icon file served under /icons/<name>. Anything else is a 404. */
export const APP_ICONS: Record<string, AppIconSpec> = {
  "favicon-32.png": { size: 32, maskable: false },
  "apple-180.png": { size: 180, maskable: false },
  "icon-192.png": { size: 192, maskable: false },
  "icon-512.png": { size: 512, maskable: false },
  "maskable-512.png": { size: 512, maskable: true },
};

export function appIconSpec(name: string): AppIconSpec | null {
  return Object.prototype.hasOwnProperty.call(APP_ICONS, name) ? (APP_ICONS[name] ?? null) : null;
}

/** Height of the drop as a share of the icon's edge. */
export function dropScale(spec: AppIconSpec): number {
  return spec.maskable ? 0.46 : 0.58;
}
