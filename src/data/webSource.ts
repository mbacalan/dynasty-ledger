import flagLinksUrl from "../generated/flag-links.json?url";
import glossaryUrl from "../generated/glossary.json?url";
import indexUrl from "../generated/index.json?url";
import searchUrl from "../generated/search.json?url";
import type { DataSource } from "./source.ts";

// `?url` keeps the 20+ MB of dialog JSON out of the JS bundle: each file is
// emitted as a content-hashed asset and fetched only when opened.
const dialogUrls = import.meta.glob<string>("../generated/dialogs/*.json", {
  query: "?url",
  import: "default",
  eager: true,
});

const questUrls = import.meta.glob<string>("../generated/quests/*.json", {
  query: "?url",
  import: "default",
  eager: true,
});

async function fetchJson<T>(url: string | undefined, what: string): Promise<T> {
  if (!url) throw new Error(`No ${what} in this build of the data`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (HTTP ${res.status})`);
  return (await res.json()) as T;
}

/** The data `npm run data` built into the site. */
export const webSource: DataSource = {
  index: () => fetchJson(indexUrl, "index"),
  dialog: (id) => fetchJson(dialogUrls[`../generated/dialogs/${id}.json`], `dialog ${id}`),
  quest: (id) => fetchJson(questUrls[`../generated/quests/${id}.json`], `details for quest ${id}`),
  flagLinks: () => fetchJson(flagLinksUrl, "counter links"),
  glossary: () => fetchJson(glossaryUrl, "glossary"),
  search: () => fetchJson(searchUrl, "search lines"),
};
