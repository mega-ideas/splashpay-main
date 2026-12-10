import Image from "next/image";

/**
 * The Splashz mark: the teal swirl "S". Decorative (the name always sits
 * next to it as text). `tile` puts it on a white rounded tile, for places
 * where it needs to read as an app icon.
 */
export function SplashzMark({ size = 64, className, tile = false }: { size?: number; className?: string; tile?: boolean }) {
  const img = (
    <Image
      src={size > 96 ? "/brand/splashz-mark-512.png" : "/brand/splashz-mark-256.png"}
      alt=""
      width={tile ? Math.round(size * 0.68) : size}
      height={tile ? Math.round(size * 0.68) : size}
      priority
      draggable={false}
      className="select-none"
    />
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
