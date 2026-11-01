// localStorage can be full or disabled (private windows, blocked site data). Reads then fall back
// to nothing and writes are skipped: the app still works, it just won't remember.

/** The stored value, decoded; undefined when missing, unreadable or undecodable. */
export function readStored<T>(key: string, decode: (raw: string) => T): T | undefined {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? undefined : decode(raw);
  } catch {
    return undefined;
  }
}

/** Stores a value, or removes it when null. */
export function writeStored(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Not persisted; fine for this session.
  }
}
