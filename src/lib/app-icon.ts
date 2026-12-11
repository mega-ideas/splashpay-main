// The Splashz app icon: the Z mark with blue droplets (public/brand) on a white
// tile. Used for the home-screen icon (iOS "Add to Home Screen"), the web
// manifest and the favicon. Image files can't read CSS variables, so the
// tile colours are written out here.

export const ICON_COLORS = {
  from: "#ffffff",
  to: "#eaf3f4",
} as const;

/** The mark the icons draw, read at build time. */
export const ICON_MARK_PATH = "public/brand/splashz-mark-512.png";

export type AppIconSpec = {
  /** Square edge in pixels. */
  size: number;
  /**
   * Maskable icons are cropped to a circle by Android launchers, so the mark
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

/** Height of the mark as a share of the icon's edge. */
export function dropScale(spec: AppIconSpec): number {
  return spec.maskable ? 0.46 : 0.58;
}
