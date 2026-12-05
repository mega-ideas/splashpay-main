import "server-only";
import { serverEnv } from "@/server/env";
import { ApiError } from "@/server/errors";
import { publicConfig } from "@/lib/config";
import { zekeCapSen } from "@/lib/zeke/parse";

// Zeke's flags (spec section 8) and which providers this server can call.
// Only whether a key is present is ever read here, never its value.

function flag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === "") return fallback;
  return value.trim().toLowerCase() === "true";
}

export type ProviderState = "ready" | "no-key" | "off";

export interface ZekeCaps {
  enabled: boolean;
  voice: ProviderState;
  upload: ProviderState;
  allowance: boolean;
  capSen: string;
}

export function zekeCaps(): ZekeCaps {
  const env = serverEnv();
  const enabled = flag(env.ZEKE_ENABLED, true);
  const voiceOn = flag(env.VOICE_ENABLED, true);
  return {
    enabled,
    voice: !enabled || !voiceOn ? "off" : env.OPENAI_API_KEY ? "ready" : "no-key",
    upload: !enabled ? "off" : env.ANTHROPIC_API_KEY ? "ready" : "no-key",
    allowance: flag(env.ZEKE_ALLOWANCE_ENABLED, false),
    capSen: zekeCapSen(publicConfig.cluster).toString(),
  };
}

export const NOT_SET_UP = "Not set up on this server.";

export function assertZekeOn() {
  if (!zekeCaps().enabled) throw new ApiError(503, "Zeke is off on this server.");
}
