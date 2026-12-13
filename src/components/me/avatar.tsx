"use client";

import Image from "next/image";
import { useAvatar } from "@/components/me/device-store";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { cn } from "@/lib/cn";

/** The profile circle: the photo saved on this device, else Zeke's face. */
export function ProfileAvatar({ size = 88, className }: { handle?: string | null; address?: string | null; size?: number; className?: string }) {
  const photo = useAvatar();
  return (
    <span
      className={cn("orb orb-teal orb-round shrink-0 overflow-hidden", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={photo ? "Your profile photo" : "Zeke, your default picture"}
    >
      {photo ? (
        <Image src={photo} alt="" width={size} height={size} unoptimized className="h-full w-full object-cover" />
      ) : (
        <ZekeFace size={size >= 80 ? "xl" : size >= 56 ? "lg" : "md"} />
      )}
    </span>
  );
}
