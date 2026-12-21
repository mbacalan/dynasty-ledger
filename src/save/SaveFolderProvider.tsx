import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import { otherPlaythrough, type SaveState } from "./parseSave.ts";
import {
  canRead,
  folderSupported,
  newestSave,
  pickFolder,
  POLL_MS,
  readSave,
  rememberedFolder,
  rememberFolder,
  same,
  shouldRead,
  type Stamp,
  stampOf,
} from "./saveFolder.ts";
import { type FolderState, SaveFolderContext } from "./saveFolderStore.ts";
import { useSave } from "./saveStore.ts";

interface Progress {
  file?: string;
  readAt?: number;
  empty?: boolean;
  updating?: boolean;
  other?: SaveState;
  problem?: string;
}

const isError = (e: unknown, name: string) => e instanceof DOMException && e.name === name;

/**
 * Follows the game's Saved Games folder: while the tab is visible it looks at the folder every few
 * seconds and loads the newest save once the game has finished writing it (see `shouldRead`).
 * A save from another playthrough than the loaded one waits for the player's word instead.
 * It only ever reads; saveFolder.ts holds every call that touches the folder.
 */
export function SaveFolderProvider({ children }: { children: ReactNode }) {
  const { save: loaded, setSave } = useSave();
  const supported = folderSupported();
  // One state, so restoring last visit's folder can't undo a folder picked meanwhile.
  const [tracked, setTracked] = useState<{
    folder: FileSystemDirectoryHandle;
    watching: boolean;
  } | null>(null);
  const folder = tracked?.folder;
  const watching = tracked?.watching ?? false;
  const [progress, setProgress] = useState<Progress>({});
  const setWatching = (on: boolean) => setTracked((t) => t && { ...t, watching: on });

  // A folder picked on an earlier visit is followed again if the browser kept the permission;
  // otherwise it waits for "Resume watching".
  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    void (async () => {
      const remembered = await rememberedFolder();
      if (!remembered) return;
      const granted = await canRead(remembered, false).catch(() => false);
      if (cancelled) return;
      setTracked((t) => t ?? { folder: remembered, watching: granted });
    })();
    return () => {
      cancelled = true;
    };
  }, [supported]);

  const load = (save: SaveState) => {
    setSave(save);
    setProgress({ file: save.fileName, readAt: Date.now(), empty: false, updating: false });
  };

  // Not a dependency of the loop below: restarting it would forget which version was read.
  const receive = useEffectEvent((save: SaveState) => {
    if (loaded && otherPlaythrough(save, loaded)) {
      setProgress((p) => ({
        ...p,
        empty: false,
        updating: false,
        problem: undefined,
        other: save,
      }));
    } else load(save);
  });

  useEffect(() => {
    if (!folder || !watching) return;
    let previous: Stamp | undefined;
    let handled: Stamp | undefined;
    let busy = false;
    let stopped = false;

    const look = async () => {
      if (busy || stopped || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const newest = await newestSave(folder);
        const stamp = newest && stampOf(newest);
        // Only set when they change, so an unchanged folder doesn't re-render every look.
        const updating = !!newest && !same(stamp, handled);
        setProgress((p) =>
          p.empty === !newest && !!p.updating === updating ? p : { ...p, empty: !newest, updating },
        );
        if (newest && shouldRead(stamp, previous, handled, Date.now())) {
          handled = stamp;
          try {
            const save = await readSave(newest);
            if (stopped) return;
            receive(save);
          } catch {
            // Unreadable or changed under us: the loaded save stays, and the next save is tried.
            if (!stopped) {
              setProgress((p) => ({
                ...p,
                updating: false,
                problem: `Couldn't read ${newest.name}. Waiting for the next save.`,
              }));
            }
          }
        }
        previous = stamp;
      } catch (e) {
        if (stopped) return;
        setWatching(false);
        setProgress({
          problem: isError(e, "NotAllowedError")
            ? undefined
            : "The save folder can't be read any more. Pick it again.",
        });
      } finally {
        busy = false;
      }
    };

    void look();
    const timer = setInterval(look, POLL_MS);
    document.addEventListener("visibilitychange", look);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [folder, watching]);

  const watch = async () => {
    let picked: FileSystemDirectoryHandle;
    try {
      picked = await pickFolder();
    } catch (e) {
      if (!isError(e, "AbortError")) {
        setProgress({
          problem: "That folder can't be opened. Pick the game's Saved Games folder.",
        });
      }
      return;
    }
    await rememberFolder(picked);
    setProgress({});
    setTracked({ folder: picked, watching: true });
  };

  const resume = async () => {
    if (folder && (await canRead(folder, true))) {
      setProgress({});
      setWatching(true);
    }
  };

  // The save loaded by hand meanwhile may be from the same playthrough as the one held back.
  const other =
    progress.other && loaded && otherPlaythrough(progress.other, loaded)
      ? progress.other
      : undefined;

  const switchToOther = () => {
    if (other) load(other);
  };

  const stop = () => {
    void rememberFolder(null);
    setTracked(null);
    setProgress({});
  };

  const state: FolderState = !folder
    ? { kind: "off", problem: progress.problem }
    : watching
      ? { kind: "watching", folder: folder.name, ...progress, other }
      : { kind: "paused", folder: folder.name, problem: progress.problem };

  return (
    <SaveFolderContext value={{ supported, state, watch, resume, switchToOther, stop }}>
      {children}
    </SaveFolderContext>
  );
}
