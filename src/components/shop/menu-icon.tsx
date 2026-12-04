import { Bread, BowlFood, Cake, Coffee, ForkKnife } from "@phosphor-icons/react";

const MAP = { coffee: Coffee, bread: Bread, cake: Cake, bowl: BowlFood } as const;

export function MenuIcon({ name, size = 22 }: { name: string; size?: number }) {
  const Icon = MAP[name as keyof typeof MAP] ?? ForkKnife;
  return <Icon size={size} weight="fill" />;
}
