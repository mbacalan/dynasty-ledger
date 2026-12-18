import type {
  AtlasIndex,
  DialogData,
  FlagLinks,
  Glossary,
  Id,
  QuestDetails,
  SearchCorpus,
} from "../shared/schema.ts";

/**
 * Where the extracted game data comes from: files built into the site (`npm run data`), or, on
 * the hosted site, what the player's browser extracted from their own game file.
 */
export interface DataSource {
  index(): Promise<AtlasIndex>;
  /** Rejects for an id the data doesn't have. */
  dialog(id: Id): Promise<DialogData>;
  quest(id: Id): Promise<QuestDetails>;
  flagLinks(): Promise<FlagLinks>;
  glossary(): Promise<Glossary>;
  /** Every line, for the search; large, so asked for only when the search is opened. */
  search(): Promise<SearchCorpus>;
}

// A build-time constant: each build keeps one branch, so the local build's data files never
// reach the hosted site, which must carry no game text.
export const dataSource: Promise<DataSource> =
  import.meta.env.MODE === "hosted"
    ? import("../hosted/dataStore.ts").then((m) => m.storedSource)
    : import("./webSource.ts").then((m) => m.webSource);
