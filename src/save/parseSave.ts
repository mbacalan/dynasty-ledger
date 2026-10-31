import { type JournalEvent, parseHistory } from "./history.ts";
import { readZipEntries } from "./zip.ts";

export type FactState = "Started" | "Completed" | "Failed" | "None";

export interface ObjectiveProgress {
  state: FactState;
  /** In-game time ("hh:mm:ss" or "d.hh:mm:ss") when the objective was given. */
  startedAt?: string;
}

export interface AchievementProgress {
  unlocked: boolean;
  /** Progress on counting achievements (e.g. kills); 0 for one-shot ones. */
  counter: number;
}

export interface SaveState {
  fileName: string;
  saveName: string;
  character: string;
  playtime: string;
  savedAt: string;
  answers: Set<string>;
  cues: Set<string>;
  dialogs: Set<string>;
  answerLists: Set<string>;
  quests: Map<string, FactState>;
  objectives: Map<string, ObjectiveProgress>;
  flags: Map<string, number>;
  achievements: Map<string, AchievementProgress>;
  /** Chronological events from the save's history log; empty if the save has none. */
  journal: JournalEvent[];
}

interface RawFact {
  $type?: string;
  Blueprint?: string;
  m_State?: FactState;
  m_ObjectiveStartTime?: string;
  PersistentObjectives?: RawFact[];
}

interface RawPlayer {
  m_Dialog?: {
    SelectedAnswers?: string[];
    ShownCues?: string[];
    ShownDialogs?: string[];
    ShownAnswerLists?: string[];
  };
  m_QuestBook?: { Facts?: { m_Facts?: RawFact[] } };
  m_UnlockableFlags?: { m_UnlockedFlags?: Array<{ Key: string; Value: number }> };
  Achievements?: {
    m_Achievements?: Array<{ Data?: string; IsUnlocked?: boolean; Counter?: number }>;
  };
}

interface RawHeader {
  Name?: string;
  PlayerCharacterName?: string;
  GameTotalTime?: string;
  SystemSaveTime?: string;
}

export async function parseSaveFile(file: File): Promise<SaveState> {
  const entries = await readZipEntries(file, ["player.json", "header.json", "history"]);
  const playerJson = entries.get("player.json");
  if (!playerJson)
    throw new Error(`${file.name} has no player.json. Is it a Rogue Trader save (.zks)?`);
  const player = JSON.parse(playerJson) as RawPlayer;
  const header = JSON.parse(entries.get("header.json") ?? "{}") as RawHeader;

  const quests = new Map<string, FactState>();
  const objectives = new Map<string, ObjectiveProgress>();
  // Objectives appear in full inside their quest; m_Facts also lists them again as `$ref` stubs, which lack a Blueprint and are skipped.
  for (const fact of player.m_QuestBook?.Facts?.m_Facts ?? []) {
    if (!fact.Blueprint || !fact.m_State) continue;
    if (fact.$type?.includes("QuestSystem.Quest,")) quests.set(fact.Blueprint, fact.m_State);
    else
      objectives.set(fact.Blueprint, { state: fact.m_State, startedAt: fact.m_ObjectiveStartTime });
    for (const o of fact.PersistentObjectives ?? []) {
      if (o.Blueprint && o.m_State)
        objectives.set(o.Blueprint, { state: o.m_State, startedAt: o.m_ObjectiveStartTime });
    }
  }

  const dialog = player.m_Dialog ?? {};
  return {
    fileName: file.name,
    saveName: header.Name ?? file.name,
    character: header.PlayerCharacterName ?? "Lord Captain",
    playtime: header.GameTotalTime ?? "",
    savedAt: header.SystemSaveTime ?? new Date(file.lastModified).toISOString(),
    answers: new Set(dialog.SelectedAnswers),
    cues: new Set(dialog.ShownCues),
    dialogs: new Set(dialog.ShownDialogs),
    answerLists: new Set(dialog.ShownAnswerLists),
    quests,
    objectives,
    flags: new Map((player.m_UnlockableFlags?.m_UnlockedFlags ?? []).map((f) => [f.Key, f.Value])),
    achievements: new Map(
      (player.Achievements?.m_Achievements ?? []).flatMap((a) =>
        a.Data ? [[a.Data, { unlocked: !!a.IsUnlocked, counter: a.Counter ?? 0 }] as const] : [],
      ),
    ),
    journal: parseHistory(entries.get("history") ?? ""),
  };
}

type Serialized = {
  [K in keyof SaveState]: SaveState[K] extends Set<infer T>
    ? T[]
    : SaveState[K] extends Map<infer K2, infer V>
      ? Array<[K2, V]>
      : SaveState[K];
};

export function serializeSave(s: SaveState): string {
  const out: Serialized = {
    ...s,
    answers: [...s.answers],
    cues: [...s.cues],
    dialogs: [...s.dialogs],
    answerLists: [...s.answerLists],
    quests: [...s.quests],
    objectives: [...s.objectives],
    flags: [...s.flags],
    achievements: [...s.achievements],
  };
  return JSON.stringify(out);
}

export function deserializeSave(json: string): SaveState {
  // Saves stored by earlier versions lack the fields added since.
  const s = JSON.parse(json) as Omit<Serialized, "achievements" | "journal"> &
    Partial<Pick<Serialized, "achievements" | "journal">>;
  return {
    ...s,
    answers: new Set(s.answers),
    cues: new Set(s.cues),
    dialogs: new Set(s.dialogs),
    answerLists: new Set(s.answerLists),
    quests: new Map(s.quests),
    objectives: new Map(s.objectives),
    flags: new Map(s.flags),
    achievements: new Map(s.achievements),
    journal: s.journal ?? [],
  };
}
