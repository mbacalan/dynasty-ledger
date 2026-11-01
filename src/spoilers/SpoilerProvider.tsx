import { type ReactNode, useState } from "react";
import { readStored, writeStored } from "../storage.ts";
import { SpoilerContext, type SpoilerMode } from "./spoilerStore.ts";

const STORAGE_KEY = "rt-atlas:spoilers";
const decode = (raw: string): SpoilerMode => (raw === "show" ? "show" : "blur");

/** `initial` replaces the stored mode for this session without being persisted. */
export function SpoilerProvider({
  initial,
  children,
}: {
  initial?: SpoilerMode;
  children: ReactNode;
}) {
  const [mode, setModeState] = useState(() => initial ?? readStored(STORAGE_KEY, decode) ?? "blur");
  const setMode = (next: SpoilerMode) => {
    setModeState(next);
    writeStored(STORAGE_KEY, next);
  };
  return <SpoilerContext value={{ mode, setMode }}>{children}</SpoilerContext>;
}
