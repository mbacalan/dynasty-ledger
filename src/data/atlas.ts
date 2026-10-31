import { use } from "react";
import indexUrl from "../generated/index.json?url";
import type { AchievementEntry, AtlasIndex, DialogData } from "../shared/schema.ts";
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

const atlasPromise = fetchJson<AtlasIndex>(indexUrl);

export function useAtlas(): AtlasIndex {
  return use(atlasPromise);
}

const achievementsPromise = atlasPromise.then(
  (atlas) => new Map(atlas.achievements.map((a) => [a.id, a])),
);

export function useAchievement(id: string): AchievementEntry | undefined {
  return use(achievementsPromise).get(id);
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
