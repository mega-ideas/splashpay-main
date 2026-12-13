import Image from "next/image";

/**
 * Shown while sign-in starts up, so the first thing on screen is Splashz and
 * not a signed-out home that flips to signed in. Covers the nav. Same night
 * teal stage as Welcome: ripples spread from the mark and a thin bar sweeps;
 * reduced motion keeps it still.
 */
export function SplashScreen() {
  return (
    <div role="status" aria-label="Loading Splashz" className="stage fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden">
      <div className="stage-grid absolute inset-0" aria-hidden="true" />
      <div className="relative grid h-48 w-48 place-items-center" aria-hidden="true">
        <div className="stage-bloom absolute inset-0 rounded-full" />
        {[0, 0.8, 1.6].map((d) => (
          <span
            key={d}
            className="splash-ripple absolute inset-8 rounded-full border"
            style={{ borderColor: "var(--stage-mint)", animationDelay: `${d}s` }}
          />
        ))}
        <div className="splash-breathe relative">
          <Image src="/brand/splashz-swirl.webp" alt="" width={92} height={92} priority draggable={false} />
        </div>
      </div>
      <p className="relative mt-1 text-[28px] font-bold tracking-[-0.03em]" style={{ color: "var(--stage-ink)" }}>
        Splashz
      </p>
      <p className="relative mt-1 text-[14px]" style={{ color: "var(--stage-sub)" }}>
        Pay, send and grow. In your own wallet.
      </p>
      <div className="relative mt-8 h-1 w-28 overflow-hidden rounded-full" style={{ background: "var(--stage-line)" }} aria-hidden="true">
        <div className="splash-sweep h-full w-1/2 rounded-full" style={{ background: "var(--stage-mint)" }} />
      </div>
    </div>
  );
}
