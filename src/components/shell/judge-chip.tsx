import { publicConfig } from "@/lib/config";

/** Small honest label: which network this build talks to. */
export function NetworkChip() {
  if (publicConfig.cluster === "mainnet-beta" && !publicConfig.judgeMode) return null;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
      style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: "currentColor" }} aria-hidden="true" />
      {publicConfig.cluster === "devnet" ? "Judge mode · devnet" : "Mainnet"}
    </span>
  );
}

/** Banner on every screen of a demo shop (spec 7). */
export function DemoShopBanner() {
  return (
    <p
      role="note"
      className="mb-3 rounded-2xl px-3.5 py-2 text-center text-[13px] font-semibold"
      style={{ background: "var(--chip-gold-bg)", color: "var(--gold-text)" }}
    >
      Demo shop by Move Labs
    </p>
  );
}
