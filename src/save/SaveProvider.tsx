import { type ReactNode, useState } from "react";
import { deserializeSave, type SaveState, serializeSave } from "./parseSave.ts";
import { SaveContext } from "./saveStore.ts";

const STORAGE_KEY = "rt-atlas:save";

function readStored(): SaveState | null {
  try {
    const json = localStorage.getItem(STORAGE_KEY);
    return json ? deserializeSave(json) : null;
  } catch {
    return null;
  }
}

/** `initial` replaces the stored save for this session without being persisted. */
export function SaveProvider({ initial, children }: { initial?: SaveState; children: ReactNode }) {
  const [save, setSaveState] = useState(() => initial ?? readStored());

  const setSave = (next: SaveState | null) => {
    setSaveState(next);
    try {
      if (next) localStorage.setItem(STORAGE_KEY, serializeSave(next));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Storage full or disabled: the save still works for this session.
    }
  };

  return <SaveContext value={{ save, setSave }}>{children}</SaveContext>;
}
