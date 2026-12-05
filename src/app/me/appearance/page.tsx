"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { motion } from "motion/react";
import { Check, Desktop, Moon, Sun } from "@phosphor-icons/react";
import { SubPage } from "@/components/shell/sub-page";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { SHEET_SPRING } from "@/lib/motion";
import { cn } from "@/lib/cn";
import { useHydrated, useStored } from "@/lib/client/storage";

const OPTIONS = [
  { value: "system", label: "System", hint: "Follows your phone", Icon: Desktop, tone: "teal" as const },
  { value: "light", label: "Light", hint: "Aurora", Icon: Sun, tone: "gold" as const },
  { value: "dark", label: "Dark", hint: "Kopi Night", Icon: Moon, tone: "ink" as const },
];

const BLUR_KEY = "splash-blur";

export default function AppearancePage() {
  const { theme, setTheme } = useTheme();
  const mounted = useHydrated();
  const storedBlur = useStored("local", BLUR_KEY);
  const [choice, setLowBlur] = useState<boolean | null>(null);
  const lowBlur = choice ?? storedBlur === "low";

  useEffect(() => {
    if (!mounted || choice === null) return;
    if (lowBlur) document.documentElement.dataset.blur = "low";
    else delete document.documentElement.dataset.blur;
    localStorage.setItem(BLUR_KEY, lowBlur ? "low" : "normal");
  }, [lowBlur, mounted, choice]);

  return (
    <SubPage title="Appearance" back="/me/security">
      <GlassCard className="px-4 py-1">
        <ul role="radiogroup" aria-label="Theme">
          {OPTIONS.map(({ value, label, hint, Icon, tone }, i) => {
            const active = mounted && theme === value;
            return (
              <li key={value} className={cn(i > 0 && "border-t border-line")}>
                <button
                  role="radio"
                  aria-checked={active}
                  onClick={() => setTheme(value)}
                  className="press flex min-h-16 w-full items-center gap-3 py-3 text-left"
                >
                  <Orb tone={tone} size="md">
                    <Icon size={20} weight="fill" />
                  </Orb>
                  <span className="flex-1">
                    <span className="block text-[16px] font-semibold">{label}</span>
                    <span className="block text-[13px] text-sub">{hint}</span>
                  </span>
                  {active ? (
                    <motion.span layoutId="theme-check" transition={SHEET_SPRING} className="btn-primary grid h-8 w-8 place-items-center rounded-full">
                      <Check size={16} weight="bold" />
                    </motion.span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </GlassCard>

      <GlassCard className="flex items-center gap-3 p-4">
        <div className="flex-1">
          <p className="text-[16px] font-semibold">Lighter glass</p>
          <p className="text-[13px] text-sub">Less blur, for smoother scrolling on older phones.</p>
        </div>
        {/* 44 px tall hit area around the 32 px track. */}
        <button
          role="switch"
          aria-checked={lowBlur}
          aria-label="Lighter glass"
          onClick={() => setLowBlur(!lowBlur)}
          className="grid h-11 w-16 shrink-0 place-items-center rounded-full"
        >
          <span
            className={cn("relative block h-8 w-14 rounded-full transition-colors", lowBlur ? "btn-primary" : "")}
            style={lowBlur ? undefined : { background: "var(--chip-neutral-bg)", border: "1px solid var(--line)" }}
            aria-hidden="true"
          >
            <motion.span
              className="absolute top-1 h-6 w-6 rounded-full"
              style={{ background: "var(--solid)", boxShadow: "0 2px 6px rgba(0,0,0,.2)" }}
              animate={{ left: lowBlur ? 28 : 4 }}
              transition={SHEET_SPRING}
            />
          </span>
        </button>
      </GlassCard>
    </SubPage>
  );
}
