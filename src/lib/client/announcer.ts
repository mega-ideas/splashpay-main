"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { announcementLines, pickVoice, SOUND_ON, type AnnounceLang } from "@/lib/announce";
import { useHydrated, useStored } from "@/lib/client/storage";

// The café screen's "Diterima" sound: a chime, then the amount read aloud
// with the browser's own speech (no server, no recording, no key). Browsers
// only play sound after a tap, so turning it on (or any tap later) unlocks it.

export interface AnnounceSettings {
  on: boolean;
  lang: AnnounceLang;
}

const DEFAULTS: AnnounceSettings = { on: false, lang: "ms" };
const KEY = (slug: string) => `splashz-announce:v1:${slug}`;

function parse(raw: string | null): AnnounceSettings {
  if (!raw) return DEFAULTS;
  try {
    const v = JSON.parse(raw) as Partial<AnnounceSettings>;
    return { on: v.on === true, lang: v.lang === "en" ? "en" : "ms" };
  } catch {
    return DEFAULTS;
  }
}

const NO_VOICES: SpeechSynthesisVoice[] = [];
let cachedVoices = NO_VOICES;
let cachedKey = "";

function speechApi(): SpeechSynthesis | null {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function" ? window.speechSynthesis : null;
}

function voicesSnapshot(): SpeechSynthesisVoice[] {
  const list = speechApi()?.getVoices() ?? NO_VOICES;
  const key = list.map((v) => `${v.name}/${v.lang}`).join("|");
  if (key !== cachedKey) {
    cachedKey = key;
    cachedVoices = list;
  }
  return cachedVoices;
}

function subscribeVoices(cb: () => void) {
  const s = speechApi();
  s?.addEventListener?.("voiceschanged", cb);
  return () => s?.removeEventListener?.("voiceschanged", cb);
}

/** Two soft rising notes, made on the spot (no audio file). */
function chime(ctx: AudioContext) {
  const t = ctx.currentTime;
  for (const [i, freq] of [880, 1318.5].entries()) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    const start = t + i * 0.14;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.4);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.42);
  }
}

export function useAnnouncer(slug: string) {
  const hydrated = useHydrated();
  const stored = useStored("local", KEY(slug));
  const [override, setOverride] = useState<AnnounceSettings | null>(null);
  const settings = override ?? parse(stored);
  const [armed, setArmed] = useState(false);
  const voices = useSyncExternalStore(subscribeVoices, voicesSnapshot, () => NO_VOICES);
  const audio = useRef<AudioContext | null>(null);
  const canSpeak = hydrated && speechApi() !== null;
  const canKeepAwake = hydrated && "wakeLock" in navigator;
  const voice = pickVoice(voices, settings.lang);

  const save = useCallback(
    (next: AnnounceSettings) => {
      setOverride(next);
      try {
        localStorage.setItem(KEY(slug), JSON.stringify(next));
      } catch {
        /* private mode: the choice lasts this visit */
      }
    },
    [slug],
  );

  const speak = useCallback(
    (lines: (lang: AnnounceLang) => string[]) => {
      const s = speechApi();
      if (!s) return;
      for (const text of lines(voice.lang)) {
        const u = new SpeechSynthesisUtterance(text);
        if (voice.voice) u.voice = voice.voice;
        u.lang = voice.voice?.lang ?? (voice.lang === "ms" ? "ms-MY" : "en-MY");
        u.rate = 0.95;
        s.speak(u);
      }
    },
    [voice],
  );

  /** Unlock sound. Must run inside a tap. */
  const unlock = useCallback((say?: (lang: AnnounceLang) => string[]) => {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx && !audio.current) audio.current = new Ctx();
    void audio.current?.resume().catch(() => undefined);
    const s = speechApi();
    if (s) {
      s.cancel();
      if (say) speak(say);
      else {
        // A silent line: iPhone only speaks later if it has spoken in a tap.
        const u = new SpeechSynthesisUtterance(" ");
        u.volume = 0;
        s.speak(u);
      }
    }
    setArmed(true);
  }, [speak]);

  const setOn = useCallback(
    (on: boolean) => {
      save({ ...settings, on });
      if (on) unlock(() => [SOUND_ON[voice.lang]]);
      else speechApi()?.cancel();
    },
    [save, settings, unlock, voice.lang],
  );

  const setLang = useCallback((lang: AnnounceLang) => save({ ...settings, lang }), [save, settings]);

  /** Play the sound for payments that just arrived (amounts in sen, oldest first). */
  const play = useCallback(
    (amountsSen: number[]) => {
      if (!settings.on || !armed || amountsSen.length === 0) return;
      if (audio.current) chime(audio.current);
      const s = speechApi();
      if (!s) return;
      // After the chime.
      window.setTimeout(() => speak((lang) => announcementLines(amountsSen, lang)), audio.current ? 450 : 0);
    },
    [settings.on, armed, speak],
  );

  const sample = useCallback(() => {
    unlock((lang) => announcementLines([1250], lang));
  }, [unlock]);

  // Turned on in an earlier visit: the next tap anywhere unlocks sound.
  useEffect(() => {
    if (!settings.on || armed) return;
    // "click", not "pointerdown": a touch only counts as a tap for sound once lifted.
    const onTap = (e: MouseEvent) => {
      if (!(e.target instanceof Element && e.target.closest("[data-announce-start]"))) unlock();
    };
    document.addEventListener("click", onTap, { once: true, capture: true });
    return () => document.removeEventListener("click", onTap, { capture: true });
  }, [settings.on, armed, unlock]);

  // A locked phone stays silent, so keep the screen on while sound is on.
  useEffect(() => {
    if (!settings.on || !armed || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const take = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const l = await navigator.wakeLock.request("screen");
        if (gone) void l.release();
        else lock = l;
      } catch {
        /* battery saver or not allowed: the note under the switch says so */
      }
    };
    void take();
    const onVisible = () => void take();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, [settings.on, armed]);

  return {
    settings,
    armed,
    canSpeak,
    canKeepAwake,
    /** The language the words come out in: English when the phone has no Malay voice. */
    spokenLang: voice.lang,
    setOn,
    setLang,
    unlock: () => unlock(),
    play,
    sample,
  };
}
