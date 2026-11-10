import { use } from "react";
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
import { dataSource } from "./source.ts";

export interface Atlas extends AtlasIndex {
  questById: Map<Id, QuestEntry>;
  achievementById: Map<Id, AchievementEntry>;
}

// Loaded on first use rather than at import: the hosted site extracts its data first.
let atlas: Promise<Atlas> | undefined;

export function useAtlas(): Atlas {
  atlas ??= dataSource
    .then((source) => source.index())
    .then((index): Atlas => ({
      ...index,
      questById: new Map(index.quests.map((q) => [q.id, q])),
      achievementById: new Map(index.achievements.map((a) => [a.id, a])),
    }));
  return use(atlas);
}

const questDetails = new Map<Id, Promise<QuestDetails>>();

/** What a quest's page needs beyond the index (description, conversations, objective links). */
export function useQuestDetails(id: Id): QuestDetails {
  let promise = questDetails.get(id);
  if (!promise) {
    promise = dataSource.then((source) => source.quest(id));
    questDetails.set(id, promise);
  }
  return use(promise);
}

let flagLinks: Promise<FlagLinks> | undefined;

/** Where each counter is changed or checked; loaded the first time the counters page needs it. */
export function useFlagLinks(): FlagLinks {
  flagLinks ??= dataSource.then((source) => source.flagLinks());
  return use(flagLinks);
}

let glossary: Promise<Glossary | null> | undefined;

/**
 * An encyclopedia entry for a linked term; the glossary is loaded the first time one renders.
 * Null when that failed: every term renders its entry up front, so a thrown error would take the
 * whole page down for a tooltip.
 */
export function useGlossaryEntry(id: Id): Glossary[Id] | null | undefined {
  glossary ??= dataSource.then((source) => source.glossary()).catch(() => null);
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
    promise = dataSource
      .then((source) => source.dialog(id))
      .then((data) => ({ data, outline: buildOutline(data) }));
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
