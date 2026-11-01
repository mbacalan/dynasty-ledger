import { parseSaveFile, type SaveState } from "../save/parseSave.ts";
import type { SpoilerMode } from "../spoilers/spoilerStore.ts";

export interface InitialState {
  save?: SaveState;
  spoilers?: SpoilerMode;
}

/**
 * Dev-only URL switches, so a fresh browser profile (headless screenshots) can show any page as a
 * player would: `?devsave` loads `fixtures/save.zks`, `?spoilers=show|blur` sets the spoiler mode.
 * Neither is persisted, so what the browser has stored stays untouched.
 */
export async function readUrlState(): Promise<InitialState> {
  const params = new URLSearchParams(location.search);
  const state: InitialState = {};
  const spoilers = params.get("spoilers");
  if (spoilers === "show" || spoilers === "blur") state.spoilers = spoilers;
  if (params.has("devsave")) {
    try {
      const res = await fetch("/fixtures/save.zks");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.save = await parseSaveFile(new File([await res.blob()], "save.zks"));
    } catch (e) {
      console.error("?devsave could not load fixtures/save.zks:", e);
    }
  }
  return state;
}
