/** The Splashz drop, drawn in the theme's accent. Decorative. */
export function SplashzMark({ size = 64, className }: { size?: number; className?: string }) {
  return (
    <span
      className={className}
      style={{
        display: "grid",
        placeItems: "center",
        width: size,
        height: size,
        borderRadius: size * 0.28,
        background: "var(--accent)",
        boxShadow: "var(--shadow)",
      }}
      aria-hidden="true"
    >
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 100 100">
        <path d="M50 8 C50 8 19 45 19 64 C19 81.1 32.9 95 50 95 C67.1 95 81 81.1 81 64 C81 45 50 8 50 8 Z" fill="var(--accent-text)" />
        <path d="M35 66 C35 75 41.5 81.5 50 82" fill="none" stroke="var(--accent)" strokeOpacity={0.35} strokeWidth={6} strokeLinecap="round" />
      </svg>
    </span>
  );
}
