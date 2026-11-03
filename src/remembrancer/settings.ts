import { useSyncExternalStore } from "react";
import type { Detail } from "../journal/digest.ts";
import { readStored, writeStored } from "../storage.ts";
import { DEFAULT_MODEL, isModelId, type ModelId } from "./models.ts";

// The API key stays in this browser: sessionStorage by default, so it's gone when the tab
// closes; localStorage only if the player asks to be remembered. It's never logged or exported.
const KEY = "rt-atlas:anthropic-key";
const PREFS = "rt-atlas:remembrancer";

export interface Settings {
  apiKey?: string;
  /** Whether the key is kept across visits (localStorage) rather than for this tab only. */
  remembered: boolean;
  model: ModelId;
  detail: Detail;
}

interface Prefs {
  model?: string;
  detail?: string;
}

function load(): Settings {
  const kept = readStored(KEY, (raw) => raw);
  const prefs = readStored(PREFS, (raw) => JSON.parse(raw) as Prefs) ?? {};
  return {
    apiKey: kept ?? readStored(KEY, (raw) => raw, "session"),
    remembered: kept !== undefined,
    model: prefs.model && isModelId(prefs.model) ? prefs.model : DEFAULT_MODEL,
    detail: prefs.detail === "all" ? "all" : "key",
  };
}

let settings = load();
const listeners = new Set<() => void>();

function update(next: Partial<Settings>) {
  settings = { ...settings, ...next };
  writeStored(PREFS, JSON.stringify({ model: settings.model, detail: settings.detail }));
  for (const listener of listeners) listener();
}

export const settingsStore = {
  setKey: (apiKey: string, remember: boolean) => {
    writeStored(KEY, remember ? apiKey : null);
    writeStored(KEY, remember ? null : apiKey, "session");
    update({ apiKey, remembered: remember });
  },
  forgetKey: () => {
    writeStored(KEY, null);
    writeStored(KEY, null, "session");
    update({ apiKey: undefined, remembered: false });
  },
  setModel: (model: ModelId) => update({ model }),
  setDetail: (detail: Detail) => update({ detail }),
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, () => settings);
}
