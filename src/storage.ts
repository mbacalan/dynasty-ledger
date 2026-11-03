// Web storage can be full or disabled (private windows, blocked site data). Reads then fall back
// to nothing and writes are skipped: the app still works, it just won't remember.

/** localStorage by default; "session" keeps a value only until the tab closes. */
export type StorageArea = "local" | "session";

const area = (where: StorageArea) => (where === "session" ? sessionStorage : localStorage);

/** The stored value, decoded; undefined when missing, unreadable or undecodable. */
export function readStored<T>(
  key: string,
  decode: (raw: string) => T,
  where: StorageArea = "local",
): T | undefined {
  try {
    const raw = area(where).getItem(key);
    return raw === null ? undefined : decode(raw);
  } catch {
    return undefined;
  }
}

/** Stores a value, or removes it when null. */
export function writeStored(key: string, value: string | null, where: StorageArea = "local"): void {
  try {
    if (value === null) area(where).removeItem(key);
    else area(where).setItem(key, value);
  } catch {
    // Not persisted; fine for this session.
  }
}
