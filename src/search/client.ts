import { dataSource } from "../data/source.ts";
import type { Id } from "../shared/schema.ts";
import type { SearchResult } from "./engine.ts";
import type { FromWorker, ToWorker } from "./protocol.ts";

const waiting = new Map<number, (result: SearchResult) => void>();
let requests = 0;
let ready: Promise<Worker> | undefined;
/** Kept so a worker started later still learns what the save has seen. */
let seen: Id[] = [];

const send = (worker: Worker, message: ToWorker) => worker.postMessage(message);

/**
 * Starts the search worker and hands it every line, on first use: the lines are a few megabytes
 * that most visits never need. Safe to call early (on opening the search) to have it ready.
 */
export function warmSearch(): Promise<Worker> {
  ready ??= (async () => {
    const corpus = await (await dataSource).search();
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.addEventListener("message", ({ data }: MessageEvent<FromWorker>) => {
      waiting.get(data.id)?.(data.result);
      waiting.delete(data.id);
    });
    send(worker, { type: "corpus", corpus });
    send(worker, { type: "seen", nodes: seen });
    return worker;
  })();
  // A failed load (offline, data not built) may work on the next try.
  ready.catch(() => (ready = undefined));
  return ready;
}

/** The lines the save has met, which results put first. */
export function setSeenLines(nodes: Id[]): void {
  seen = nodes;
  void ready?.then(
    (worker) => send(worker, { type: "seen", nodes }),
    () => {},
  );
}

/**
 * The first `limit` matches of `query`, among what the save has met only if `seenOnly`.
 * Rejects when the text can't be loaded.
 */
export async function searchLines(
  query: string,
  limit: number,
  seenOnly: boolean,
): Promise<SearchResult> {
  const worker = await warmSearch();
  const id = ++requests;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    send(worker, { type: "search", id, query, limit, seenOnly });
  });
}
