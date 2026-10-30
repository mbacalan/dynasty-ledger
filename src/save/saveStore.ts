import { createContext, use } from "react";
import type { SaveState } from "./parseSave.ts";

export interface SaveStore {
  save: SaveState | null;
  setSave: (save: SaveState | null) => void;
}

export const SaveContext = createContext<SaveStore | null>(null);

export function useSave(): SaveStore {
  const store = use(SaveContext);
  if (!store) throw new Error("useSave must be used inside <SaveProvider>");
  return store;
}

export function useCharacterName(): string {
  return useSave().save?.character ?? "Lord Captain";
}
