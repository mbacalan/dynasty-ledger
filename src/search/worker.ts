import { SearchEngine } from "./engine.ts";
import type { FromWorker, ToWorker } from "./protocol.ts";

// Searching happens here, off the page's thread: typing never waits for it, however much text
// there is, and the corpus is parsed and folded without a hitch in the page.
let engine: SearchEngine | undefined;

addEventListener("message", ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === "corpus") {
    engine = new SearchEngine(data.corpus);
    return;
  }
  // The page sends the corpus before anything else.
  if (!engine) return;
  if (data.type === "seen") {
    engine.setSeen(data.nodes);
    return;
  }
  const reply: FromWorker = {
    id: data.id,
    result: engine.search(data.query, data.limit, data.seenOnly),
  };
  postMessage(reply);
});
