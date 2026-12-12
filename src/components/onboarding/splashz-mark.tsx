/**
 * The Splashz mark: a slanted bold Z with three blue droplets off its tip
 * (design/preview/art/splashz-mark.svg holds the same geometry). Drawn
 * inline so the Z takes the colour of whatever surface it sits on; the droplets
 * stay brand blue. Decorative (the name always sits next to it as text).
 * `tile` puts it on a white rounded tile, for places where it needs to
 * read as an app icon. `tone="inherit"` draws the whole mark, droplets
 * included, in the current text colour: the one-colour version, for the
 * Card and any other coloured surface where brand blue would disappear.
 */
export function SplashzMark({
  size = 64,
  className,
  tile = false,
  tone = "theme",
}: {
  size?: number;
  className?: string;
  tile?: boolean;
  tone?: "theme" | "inherit";
}) {
  const inner = tile ? Math.round(size * 0.68) : size;
  // The Z pins no colour: it inherits whatever surface it is drawn on.
  // Every mark outside the Card sits on `.stage`, the dark panel in BOTH
  // themes, which sets its own `color: var(--stage-ink)`. Pinning
  // `var(--text)` here drew a near-black Z on that panel in light theme,
  // and only looked right in dark. Inheriting is a no-op on an ordinary
  // page, where the surrounding colour already is `var(--text)`.
  const img = (
    <svg
      viewBox="0 0 100 100"
      width={inner}
      height={inner}
      aria-hidden="true"
      focusable="false"
      className="select-none"
      style={{ display: "block" }}
    >
      <g fill="currentColor">
        <path d="M14.67 27.33L73.89 27.33L41.22 42.67L9.56 42.67Z" />
        <path d="M74.94 27.78C65.53 46.44 48.68 61.81 32.56 77.11L72.56 77.11 67.44 92.11 2.44 92.11C16.37 63.87 46.91 44.4 74.94 27.78Z" />
      </g>
      <g fill={tone === "inherit" ? "currentColor" : "var(--mark-drop)"}>
        <circle cx="78.67" cy="21.22" r="5.33" />
        <circle cx="88.22" cy="14.44" r="3.22" />
        <circle cx="95.56" cy="10" r="2" />
      </g>
    </svg>
  );
  if (!tile) {
    return (
      <span className={className} style={{ display: "inline-grid", placeItems: "center", width: size, height: size }} aria-hidden="true">
        {img}
      </span>
    );
  }
  return (
    <span
      className={className}
      style={{
        display: "inline-grid",
        placeItems: "center",
        width: size,
        height: size,
        borderRadius: size * 0.3,
        background: "var(--surface)",
        boxShadow: "var(--shadow)",
      }}
      aria-hidden="true"
    >
      {img}
    </span>
  );
}
