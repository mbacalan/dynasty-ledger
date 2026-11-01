import { createContext, use } from "react";
import { fillText } from "../shared/text.ts";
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

/** Fills the save's name and pronouns into game text ("Lord Captain" and "his/her" without one). */
export function useFillText(): (text: string) => string {
  const { save } = useSave();
  return (text) => fillText(text, save?.character ?? "Lord Captain", save?.gender);
}
