import { createContext, use } from "react";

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
  stop: () => void;
}

export const SaveFolderContext = createContext<SaveFolderStore | null>(null);

export function useSaveFolder(): SaveFolderStore {
  const store = use(SaveFolderContext);
  if (!store) throw new Error("useSaveFolder must be used inside <SaveFolderProvider>");
  return store;
}
