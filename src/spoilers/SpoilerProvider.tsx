import { type ReactNode, useState } from "react";
import { SpoilerContext, type SpoilerMode } from "./spoilerStore.ts";

const STORAGE_KEY = "rt-atlas:spoilers";

function readStored(): SpoilerMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === "show" ? "show" : "blur";
  } catch {
    return "blur";
  }
}

export function SpoilerProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState(readStored);
  const setMode = (next: SpoilerMode) => {
    setModeState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not persisted; fine for this session.
    }
  };
  return <SpoilerContext value={{ mode, setMode }}>{children}</SpoilerContext>;
}
