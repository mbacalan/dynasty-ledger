import type { DataSource } from "../data/source.ts";
import type { build } from "../extract/build.ts";
import { committed, openStore, request } from "../idb.ts";

// The hosted site ships no game text: each player's atlas is built in their browser from their
// own game file and kept here, in the site's IndexedDB.

const DB = "rt-atlas-data";
const STORE = "data";

export type Extracted = ReturnType<typeof build>;

/** What the stored data was made from, and when and how quickly. */
export interface DataStamp {
  /** The modding template's name, size and modification time; a game patch changes the last two. */
  file: string;
  tarSize: number;
  tarMtime: number;
  /** Which version of the extractor built it (see `__EXTRACTOR__`). */
  extractor: string;
  extractedAt: string;
  seconds: number;
}

/** Whether the stored data can be read by this version of the site. */
export const current = (stamp: DataStamp | undefined): stamp is DataStamp =>
  stamp?.extractor === __EXTRACTOR__;

let db: Promise<IDBDatabase> | undefined;
const database = () => (db ??= openStore(DB, STORE));

async function get<T>(key: string): Promise<T | undefined> {
  const store = (await database()).transaction(STORE).objectStore(STORE);
  return (await request(store.get(key))) as T | undefined;
}

async function must<T>(key: string, what: string): Promise<T> {
  const value = await get<T>(key);
  if (value === undefined) throw new Error(`No ${what} in the extracted data`);
  return value;
}

export const storedSource: DataSource = {
  index: () => must("index", "index"),
  dialog: (id) => must(`dialog:${id}`, `dialog ${id}`),
  quest: (id) => must(`quest:${id}`, `details for quest ${id}`),
  flagLinks: () => must("flag-links", "counter links"),
  glossary: () => must("glossary", "glossary"),
  search: () => must("search", "search lines"),
};

export function storedStamp(): Promise<DataStamp | undefined> {
  return get<DataStamp>("stamp").catch(() => undefined);
}

/** Replaces the stored data in one transaction, so a failed write leaves the old data whole. */
export async function storeExtracted(data: Extracted, stamp: DataStamp): Promise<void> {
  const tx = (await database()).transaction(STORE, "readwrite");
  const store = tx.objectStore(STORE);
  store.clear();
  store.put(data.index, "index");
  store.put(data.flagLinks, "flag-links");
  store.put(data.glossary, "glossary");
  store.put(data.search, "search");
  for (const dialog of data.dialogs) store.put(dialog, `dialog:${dialog.id}`);
  for (const [id, details] of data.questDetails) store.put(details, `quest:${id}`);
  store.put(stamp, "stamp");
  await committed(tx);
}
