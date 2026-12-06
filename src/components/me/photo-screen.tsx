"use client";

import { useState } from "react";
import { Camera, CheckCircle, ImageSquare, LockSimple, Sparkle, Trash } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillLink } from "@/components/glass/pill-button";
import { ProfileAvatar } from "@/components/me/avatar";
import { useAvatar, writeDevice } from "@/components/me/device-store";
import { AVATAR_KEY, AVATAR_SIZE, MAX_AVATAR_CHARS, coverCrop, photoProblem } from "@/components/me/profile";
import { SoonChip } from "@/components/grow/bits";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useJson } from "@/lib/client/hooks";
import { cn } from "@/lib/cn";

/** Decode, centre-crop and shrink to a small JPEG, all in the browser. */
async function downscale(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const { sx, sy, side } = coverCrop(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    for (const q of [0.85, 0.7, 0.55]) {
      const url = canvas.toDataURL("image/jpeg", q);
      if (url.length <= MAX_AVATAR_CHARS) return url;
    }
    throw new Error("too big");
  } finally {
    bitmap.close();
  }
}

const optionCls = "press flex min-h-14 w-full items-center gap-3 py-2 text-left";

export function PhotoScreen() {
  const wallet = useSplashWallet();
  const address = wallet.authenticated ? wallet.address : null;
  const me = useJson<{ handle: string | null }>(address ? `/api/me?wallet=${address}` : null);
  const photo = useAvatar();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<"saved" | "removed" | null>(null);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setSaved(null);
    const problem = photoProblem(file);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    try {
      const url = await downscale(file);
      writeDevice(AVATAR_KEY, url);
      setSaved("saved");
    } catch {
      setError("Couldn't read that photo. Try a JPEG or PNG.");
    } finally {
      setBusy(false);
    }
  }

  function remove() {
    try {
      writeDevice(AVATAR_KEY, null);
      setSaved("removed");
      setError(null);
    } catch {
      setError("Couldn't remove it. Check this browser allows storage.");
    }
  }

  return (
    <>
      <GlassCard strong className="flex flex-col items-center gap-3 p-5 text-center">
        <ProfileAvatar handle={me.data?.handle ?? null} address={address} size={120} />
        <p className="flex items-center gap-1.5 text-[14px] font-semibold">
          <LockSimple size={16} weight="fill" className="text-teal" aria-hidden="true" />
          Stays on this phone
        </p>
        <p className="text-[14px] text-sub">
          Your photo is shrunk and saved in this browser only. It&apos;s never uploaded to Splashz or anyone else, so other people don&apos;t see it and it won&apos;t follow you
          to another device.
        </p>
      </GlassCard>

      <div aria-live="polite">
        {saved ? (
          <p className="flex items-center gap-2 rounded-2xl px-3.5 py-2 text-[14px] font-semibold" style={{ background: "var(--chip-green-bg)", color: "var(--green-text)" }}>
            <CheckCircle size={18} weight="fill" /> {saved === "saved" ? "Photo saved on this phone" : "Photo removed"}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-2xl px-3.5 py-2 text-[14px] font-semibold" style={{ background: "var(--chip-red-bg)", color: "var(--red-text)" }}>
            {error}
          </p>
        ) : null}
      </div>

      <GlassCard className={cn("px-4 py-1", busy && "pointer-events-none opacity-60")} aria-busy={busy}>
        <label className={optionCls}>
          <Orb tone="teal" size="md">
            <Camera size={20} weight="fill" />
          </Orb>
          <span className="flex-1 text-[16px] font-semibold">{busy ? "Saving…" : "Take a photo"}</span>
          <input type="file" accept="image/*" capture="user" className="sr-only" onChange={pick} disabled={busy} />
        </label>
        <label className={cn(optionCls, "border-t border-line")}>
          <Orb tone="blue" size="md">
            <ImageSquare size={20} weight="fill" />
          </Orb>
          <span className="flex-1 text-[16px] font-semibold">Choose from library</span>
          <input type="file" accept="image/*" className="sr-only" onChange={pick} disabled={busy} />
        </label>
        <div className={cn(optionCls, "border-t border-line")} aria-disabled="true">
          <Orb tone="violet" size="md">
            <Sparkle size={20} weight="fill" />
          </Orb>
          <span className="flex-1 text-[16px] font-semibold text-sub">Use an NFT from my wallet</span>
          <SoonChip label="Soon" />
        </div>
        {photo ? (
          <button type="button" onClick={remove} className={cn(optionCls, "border-t border-line")}>
            <Orb tone="red" size="md">
              <Trash size={20} weight="fill" />
            </Orb>
            <span className="flex-1 text-[16px] font-semibold text-red">Remove photo</span>
          </button>
        ) : null}
      </GlassCard>

      <PillLink href="/me" variant="secondary" size="lg" data-rise>
        Done
      </PillLink>
    </>
  );
}
