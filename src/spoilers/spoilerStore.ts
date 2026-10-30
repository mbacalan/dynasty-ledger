import { createContext, use } from "react";

export type SpoilerMode = "blur" | "show";

export interface SpoilerStore {
  mode: SpoilerMode;
  setMode: (mode: SpoilerMode) => void;
}

export const SpoilerContext = createContext<SpoilerStore>({ mode: "blur", setMode: () => {} });

export function useSpoilers(): SpoilerStore {
  return use(SpoilerContext);
}
