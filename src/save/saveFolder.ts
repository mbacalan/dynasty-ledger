import { parseSaveFile, type SaveState } from "./parseSave.ts";

// Everything that touches the Saved Games folder lives here, and all of it only reads. The folder
// is opened with read permission alone, so writing would need a second permission prompt the app
// never asks for; readOnly.test.ts fails the build if a write-capable API appears in the source.

/** How often the folder is looked at while the tab is visible. */
export const POLL_MS = 5000;
/** How long the newest save must have gone unwritten before it's read. */
export const SETTLE_MS = 4000;

/** Identifies one version of a save file. */
export interface Stamp {
  name: string;
  size: number;
  lastModified: number;
}

export const stampOf = ({ name, size, lastModified }: File): Stamp => ({
  name,
  size,
  lastModified,
});

export const same = (a: Stamp | undefined, b: Stamp | undefined) =>
  !!a && !!b && a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

/**
 * Whether to read the newest save now. Only a version not handled yet (read, or failed to
 * read), that looked the same at the previous look and hasn't been written for SETTLE_MS:
 * the game may still be writing anything fresher, and a save mid-write is never touched.
 */
export function shouldRead(
  newest: Stamp | undefined,
  previousLook: Stamp | undefined,
  handled: Stamp | undefined,
  now: number,
): boolean {
  if (!newest || same(newest, handled)) return false;
  return same(newest, previousLook) && now - newest.lastModified >= SETTLE_MS;
}

/**
 * The most recently written save in the folder. Listing the folder and asking for a file only
 * reads names, sizes and dates; no save's contents are opened here.
 */
export async function newestSave(folder: FileSystemDirectoryHandle): Promise<File | undefined> {
  let newest: File | undefined;
  for await (const entry of folder.values()) {
    if (!(entry instanceof FileSystemFileHandle) || !entry.name.toLowerCase().endsWith(".zks")) {
      continue;
    }
    // The game deletes old autosaves as it rotates them; one gone since the listing is skipped.
    const file = await entry.getFile().catch(() => undefined);
    if (file && (!newest || file.lastModified > newest.lastModified)) newest = file;
  }
  return newest;
}

/**
 * Reads a save's bytes in one go and parses that copy, so the file is open only for that single
 * read. If the game rewrote it since it was listed, the browser refuses the read and nothing
 * changes.
 */
export async function readSave(file: File): Promise<SaveState> {
  const bytes = await file.arrayBuffer();
  return parseSaveFile(new File([bytes], file.name, { lastModified: file.lastModified }));
}

export const folderSupported = () => typeof window.showDirectoryPicker === "function";

/** Asks the player to pick the folder, for reading only. */
export function pickFolder(): Promise<FileSystemDirectoryHandle> {
  return window.showDirectoryPicker!({ id: "rt-atlas-saves", mode: "read" });
}

/** Whether the app may still read the folder; with `ask`, prompts for it (needs a click). */
export async function canRead(folder: FileSystemDirectoryHandle, ask: boolean): Promise<boolean> {
  if ((await folder.queryPermission({ mode: "read" })) === "granted") return true;
  return ask && (await folder.requestPermission({ mode: "read" })) === "granted";
}

// The picked folder is remembered across visits. Its handle can't go in localStorage, so it's
// kept in IndexedDB; failures there (private windows) only mean picking it again next time.

const DB = "rt-atlas";
const STORE = "handles";
const KEY = "save-folder";

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function handles(access: IDBTransactionMode): Promise<IDBObjectStore> {
  const open = indexedDB.open(DB, 1);
  open.onupgradeneeded = () => open.result.createObjectStore(STORE);
  return (await done(open)).transaction(STORE, access).objectStore(STORE);
}

export async function rememberedFolder(): Promise<FileSystemDirectoryHandle | undefined> {
  try {
    return await done<FileSystemDirectoryHandle | undefined>((await handles("readonly")).get(KEY));
  } catch {
    return undefined;
  }
}

export async function rememberFolder(folder: FileSystemDirectoryHandle | null): Promise<void> {
  try {
    const store = await handles("readwrite");
    if (folder) await done(store.put(folder, KEY));
    else await done(store.delete(KEY));
  } catch {
    // Not remembered; the player picks the folder again next visit.
  }
}
