"use client";

import Image from "next/image";
import { useAvatar } from "@/components/me/device-store";
import { initials } from "@/components/me/profile";
import { cn } from "@/lib/cn";

/** The profile circle: the photo saved on this device, else initials. */
export function ProfileAvatar({ handle, address, size = 88, className }: { handle: string | null; address: string | null; size?: number; className?: string }) {
  const photo = useAvatar();
  return (
    <span
      className={cn("orb orb-teal orb-round shrink-0 overflow-hidden", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={photo ? "Your profile photo" : "Your initials"}
    >
      {photo ? (
        <Image src={photo} alt="" width={size} height={size} unoptimized className="h-full w-full object-cover" />
      ) : (
        <span className="font-bold" style={{ fontSize: Math.round(size * 0.34) }} aria-hidden="true">
          {initials(handle, address)}
        </span>
      )}
    </span>
  );
}
