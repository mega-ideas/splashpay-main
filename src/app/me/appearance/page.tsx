"use client";

import { useTheme } from "next-themes";
import { motion } from "motion/react";
import { Check, Desktop, Moon, Sun } from "@phosphor-icons/react";
import { SubPage } from "@/components/shell/sub-page";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { SHEET_SPRING } from "@/lib/motion";
import { cn } from "@/lib/cn";
import { useHydrated } from "@/lib/client/storage";

const OPTIONS = [
  { value: "system", label: "System", hint: "Follows your phone", Icon: Desktop, tone: "teal" as const },
  { value: "light", label: "Light", hint: "Off-white", Icon: Sun, tone: "gold" as const },
  { value: "dark", label: "Dark", hint: "Kopi Night", Icon: Moon, tone: "ink" as const },
];

export default function AppearancePage() {
  const { theme, setTheme } = useTheme();
  const mounted = useHydrated();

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

    </SubPage>
  );
}
