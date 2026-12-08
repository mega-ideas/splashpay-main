import { SplashzMark } from "./splashz-mark";

/**
 * Shown while sign-in starts up, so the first thing on screen is Splashz and
 * not a signed-out home that flips to signed in. Covers the nav. Ripples
 * spread from the drop and a thin bar sweeps; reduced motion keeps it still.
 */
export function SplashScreen() {
  return (
    <div
      role="status"
      aria-label="Loading Splashz"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden"
      style={{
        background: "var(--page-glow) no-repeat top / 100% 520px, var(--bg-base)",
      }}
    >
      <div className="relative grid h-40 w-40 place-items-center">
        {[0, 0.8, 1.6].map((d) => (
          <span
            key={d}
            className="splash-ripple absolute inset-6 rounded-full border-2"
            style={{ borderColor: "var(--accent)", animationDelay: `${d}s` }}
            aria-hidden="true"
          />
        ))}
        <div className="splash-breathe relative">
          <SplashzMark size={84} />
        </div>
      </div>
      <p className="mt-2 text-[28px] font-bold tracking-[-0.03em]">Splashz</p>
      <p className="mt-1 text-[14px] text-sub">Pay, send and grow. In your own wallet.</p>
      <div className="mt-8 h-1 w-28 overflow-hidden rounded-full" style={{ background: "var(--well-strong)" }} aria-hidden="true">
        <div className="splash-sweep h-full w-1/2 rounded-full" style={{ background: "var(--accent)" }} />
      </div>
    </div>
  );
}
