"use client";

import { useState } from "react";
import { useTheme } from "next-themes";
import { motion } from "motion/react";
import { Check, Desktop, Moon, Sun } from "@/components/icons";
import { SubPage } from "@/components/shell/sub-page";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { applyPalette, currentPalette, patchPrefs } from "@/lib/client/palette";
import { useHydrated } from "@/lib/client/storage";
import { BLUEPRINT_PALETTES, PALETTES, PALETTE_LABEL, PALETTE_SWATCH, isAppearance, type Palette } from "@/lib/prefs";
import { SHEET_SPRING } from "@/lib/motion";
import { cn } from "@/lib/cn";

/** The Blueprint looks first: they are the current design direction. */
const ORDER: readonly Palette[] = [...BLUEPRINT_PALETTES, ...PALETTES.filter((p) => !(BLUEPRINT_PALETTES as readonly string[]).includes(p))];

const APPEARANCE = [
  { value: "system", label: "System", hint: "Follows your phone", Icon: Desktop, tone: "teal" as const },
  { value: "light", label: "Light", hint: "White", Icon: Sun, tone: "gold" as const },
  { value: "dark", label: "Dark", hint: "Black", Icon: Moon, tone: "ink" as const },
];

function Tick({ id }: { id: string }) {
  return (
    <motion.span layoutId={id} transition={SHEET_SPRING} className="btn-primary grid h-8 w-8 shrink-0 place-items-center rounded-full">
      <Check size={16} weight="bold" />
    </motion.span>
  );
}

/** The row that opens each group in the list. Not focusable, so it doesn't
    break arrow-key movement through the radios. */
const GROUP: Partial<Record<Palette, string>> = {
  blueprint: "Blueprint",
  clean: "Original",
};

/** Profile → Theme (D56, D59): eight themes, then System / Light / Dark. */
export function ThemeScreen() {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const { theme, setTheme } = useTheme();
  const mounted = useHydrated();
  // Read from <html> (the boot script set it); shown only once hydrated.
  const [palette, setPalette] = useState<Palette>(() => currentPalette());

  function pickPalette(p: Palette) {
    setPalette(p);
    applyPalette(p, { animate: true });
    void patchPrefs(address, { theme: p });
  }

  function pickAppearance(v: string) {
    setTheme(v);
    if (isAppearance(v)) void patchPrefs(address, { appearance: v });
  }

  return (
    <SubPage title="Theme" back="/me">
      <GlassCard className="px-4 py-1">
        <ul role="radiogroup" aria-label="Theme">
          {ORDER.map((p, i) => {
            const active = mounted && palette === p;
            const sw = PALETTE_SWATCH[p];
            const group = GROUP[p];
            return (
              <li key={p} className={cn(i > 0 && !group && "border-t border-line")}>
                {group ? (
                  <h2 className={cn("px-1 pb-1 text-[13px] font-semibold text-sub", i > 0 ? "border-t border-line pt-4" : "pt-3")}>{group}</h2>
                ) : null}
                <button role="radio" aria-checked={active} onClick={() => pickPalette(p)} className="press flex min-h-16 w-full items-center gap-3 py-3 text-left">
                  <span
                    aria-hidden="true"
                    className="relative h-[30px] w-[44px] shrink-0 rounded-[9px]"
                    style={{ background: sw.page, boxShadow: "inset 0 0 0 1px rgba(16,24,40,.12)" }}
                  >
                    <span className="absolute bottom-[6px] right-[6px] h-3 w-3 rounded-full" style={{ background: sw.accent }} />
                  </span>
                  <span className="flex-1 text-[16px] font-semibold">{PALETTE_LABEL[p]}</span>
                  {active ? <Tick id="palette-check" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </GlassCard>

      <h2 className="mt-2 px-1 text-[14px] font-semibold text-sub">Appearance</h2>
      <GlassCard className="px-4 py-1">
        <ul role="radiogroup" aria-label="Appearance">
          {APPEARANCE.map(({ value, label, hint, Icon, tone }, i) => {
            const active = mounted && theme === value;
            return (
              <li key={value} className={cn(i > 0 && "border-t border-line")}>
                <button role="radio" aria-checked={active} onClick={() => pickAppearance(value)} className="press flex min-h-16 w-full items-center gap-3 py-3 text-left">
                  <Orb tone={tone} size="md">
                    <Icon size={20} weight="fill" />
                  </Orb>
                  <span className="flex-1">
                    <span className="block text-[16px] font-semibold">{label}</span>
                    <span className="block text-[13px] text-sub">{hint}</span>
                  </span>
                  {active ? <Tick id="appearance-check" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </GlassCard>
    </SubPage>
  );
}
