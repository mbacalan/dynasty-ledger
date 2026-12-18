import type { Id, SearchCorpus } from "../shared/schema.ts";
import type { SearchResult } from "./engine.ts";

/** What the page sends the search worker. The corpus comes first, once. */
export type ToWorker =
  | { type: "corpus"; corpus: SearchCorpus }
  | { type: "seen"; nodes: Id[] }
  | { type: "search"; id: number; query: string; limit: number; seenOnly: boolean };

export interface FromWorker {
  id: number;
  result: SearchResult;
}
