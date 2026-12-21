import { createContext, use } from "react";
import type { SaveState } from "./parseSave.ts";

export type FolderState =
  | { kind: "off"; problem?: string }
  /** Picked on an earlier visit; the browser wants a click before reading it again. */
  | { kind: "paused"; folder: string; problem?: string }
  | {
      kind: "watching";
      folder: string;
      /** The save last read, and when. */
      file?: string;
      readAt?: number;
      /** The folder has no saves: probably not the Saved Games folder. */
      empty?: boolean;
      /** A save not loaded yet is settling or being read. */
      updating?: boolean;
      /** The newest save, held back because it's from another playthrough than the loaded one. */
      other?: SaveState;
      problem?: string;
    };

export interface SaveFolderStore {
  /** Edge and Chrome only: other browsers can't be given a folder. */
  supported: boolean;
  state: FolderState;
  /** Asks the player for the Saved Games folder and starts following it. Needs a click. */
  watch: () => Promise<void>;
  /** Asks again to read a folder picked on an earlier visit. Needs a click. */
  resume: () => Promise<void>;
  /** Loads the save held back as `other`, and follows its playthrough from then on. */
  switchToOther: () => void;
  stop: () => void;
}

export const SaveFolderContext = createContext<SaveFolderStore | null>(null);

export function useSaveFolder(): SaveFolderStore {
  const store = use(SaveFolderContext);
  if (!store) throw new Error("useSaveFolder must be used inside <SaveFolderProvider>");
  return store;
}
