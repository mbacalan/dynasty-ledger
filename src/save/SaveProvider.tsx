import { type ReactNode, useState } from "react";
import { readStored, writeStored } from "../storage.ts";
import { deserializeSave, type SaveState, serializeSave } from "./parseSave.ts";
import { SaveContext } from "./saveStore.ts";

const STORAGE_KEY = "rt-atlas:save";

/** `initial` replaces the stored save for this session without being persisted. */
export function SaveProvider({ initial, children }: { initial?: SaveState; children: ReactNode }) {
  const [save, setSaveState] = useState(
    () => initial ?? readStored(STORAGE_KEY, deserializeSave) ?? null,
  );

  const setSave = (next: SaveState | null) => {
    setSaveState(next);
    writeStored(STORAGE_KEY, next && serializeSave(next));
  };

  return <SaveContext value={{ save, setSave }}>{children}</SaveContext>;
}
