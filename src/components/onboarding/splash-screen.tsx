import { SplashzMark } from "./splashz-mark";

/**
 * Shown while sign-in starts up, so the first thing on screen is Splashz and
 * not a signed-out home that flips to signed in. Covers the nav. The drop
 * breathes softly; reduced motion turns that off (globals.css).
 */
export function SplashScreen() {
  return (
    <div role="status" aria-label="Loading Splashz" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4" style={{ background: "var(--page-glow) no-repeat top / 100% 420px, var(--bg-base)" }}>
      <div className="splash-breathe">
        <SplashzMark size={76} />
      </div>
      <p className="text-[22px] font-bold tracking-tight">Splashz</p>
    </div>
  );
}
