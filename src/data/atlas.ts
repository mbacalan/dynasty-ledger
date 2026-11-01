import { use } from "react";
import flagLinksUrl from "../generated/flag-links.json?url";
import glossaryUrl from "../generated/glossary.json?url";
import indexUrl from "../generated/index.json?url";
import type {
  AchievementEntry,
  AtlasIndex,
  DialogData,
  FlagLinks,
  Glossary,
  Id,
  QuestDetails,
  QuestEntry,
} from "../shared/schema.ts";
import { buildOutline, type Outline } from "./outline.ts";

// `?url` keeps the 20+ MB of dialog JSON out of the JS bundle: each file is
// emitted as a content-hashed asset and fetched only when opened.
const dialogUrls = import.meta.glob<string>("../generated/dialogs/*.json", {
  query: "?url",
  import: "default",
  eager: true,
});

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (HTTP ${res.status})`);
  return (await res.json()) as T;
}

export interface Atlas extends AtlasIndex {
  questById: Map<Id, QuestEntry>;
  achievementById: Map<Id, AchievementEntry>;
}

const atlasPromise = fetchJson<AtlasIndex>(indexUrl).then((index): Atlas => ({
  ...index,
  questById: new Map(index.quests.map((q) => [q.id, q])),
  achievementById: new Map(index.achievements.map((a) => [a.id, a])),
}));

export function useAtlas(): Atlas {
  return use(atlasPromise);
}

const questUrls = import.meta.glob<string>("../generated/quests/*.json", {
  query: "?url",
  import: "default",
  eager: true,
});

const questDetails = new Map<Id, Promise<QuestDetails>>();

/** What a quest's page needs beyond the index (description, conversations, objective links). */
export function useQuestDetails(id: Id): QuestDetails {
  let promise = questDetails.get(id);
  if (!promise) {
    const url = questUrls[`../generated/quests/${id}.json`];
    promise = url
      ? fetchJson<QuestDetails>(url)
      : Promise.reject(new Error(`No details for quest ${id}`));
    questDetails.set(id, promise);
  }
  return use(promise);
}

let flagLinks: Promise<FlagLinks> | undefined;

/** Where each counter is changed or checked; fetched the first time the counters page needs it. */
export function useFlagLinks(): FlagLinks {
  flagLinks ??= fetchJson<FlagLinks>(flagLinksUrl);
  return use(flagLinks);
}

let glossary: Promise<Glossary | null> | undefined;

/**
 * An encyclopedia entry for a linked term; the glossary is fetched the first time one renders.
 * Null when that fetch failed: every term renders its entry up front, so a thrown error would
 * take the whole page down for a tooltip.
 */
export function useGlossaryEntry(id: Id): Glossary[Id] | null | undefined {
  glossary ??= fetchJson<Glossary>(glossaryUrl).catch(() => null);
  const loaded = use(glossary);
  return loaded && loaded[id];
}

export interface LoadedDialog {
  data: DialogData;
  outline: Outline;
}

const dialogCache = new Map<string, Promise<LoadedDialog>>();

function loadDialog(id: string): Promise<LoadedDialog> {
  let promise = dialogCache.get(id);
  if (!promise) {
    const url = dialogUrls[`../generated/dialogs/${id}.json`];
    promise = url
      ? fetchJson<DialogData>(url).then((data) => ({ data, outline: buildOutline(data) }))
      : Promise.reject(new Error(`No dialog with id ${id}`));
    dialogCache.set(id, promise);
  }
  return promise;
}

export function useDialog(id: string): LoadedDialog {
  return use(loadDialog(id));
}

const dialogSets = new Map<string, Promise<Map<string, DialogData>>>();

/** Loads several dialogs together. Pass ids in a stable order so the cached promise is reused. */
export function useDialogs(ids: string[]): Map<string, DialogData> {
  const key = ids.join(",");
  let promise = dialogSets.get(key);
  if (!promise) {
    promise = Promise.all(ids.map(async (id) => [id, (await loadDialog(id)).data] as const)).then(
      (entries) => new Map(entries),
    );
    dialogSets.set(key, promise);
  }
  return use(promise);
}
