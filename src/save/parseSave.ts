import { type JournalEvent, parseHistory } from "./history.ts";
import type { CompanionPlace } from "../shared/schema.ts";
import type { Gender } from "../shared/text.ts";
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

/**
 * Where a story state (etude) stands. "Playing" is a started one that is active now; a started
 * one can also wait, for its parent or for a rival of its group to end.
 */
export type EtudeProgress =
  | "PreStarted"
  | "Started"
  | "Playing"
  | "Completing"
  | "PreCompleted"
  | "Completed";

export interface CompanionStatus {
  /** Absent for a unit that isn't (or isn't yet) a companion. */
  place?: CompanionPlace;
  dead: boolean;
}

/**
 * What the parser reads from a save, as a number to raise whenever it learns to read more. A save
 * kept in the browser was read by whatever version was current then, and can't be read again
 * without the player picking the file: `isOutdated` tells them when that is worth doing.
 *
 * 1 (2026-12-18): story states, the party, chapter, areas and conviction ranks.
 * 2 (2026-12-21): colony contracts as quests; they were taken for steps.
 */
export const SAVE_VERSION = 2;

export interface SaveState {
  /** The `SAVE_VERSION` that read it; absent on saves stored before versions were kept. */
  version?: number;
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
  rank?: number;
  /** The Rogue Trader's pronoun gender, for "{mf|his|her}" in text. Older stored saves lack it. */
  gender?: Gender;
  /** Blueprint ids of the Rogue Trader's features: homeworld, origin, careers, talents… */
  facts: string[];
  /** Identifies the campaign across its saves. Older stored saves lack it. */
  gameId?: string;
  // What conditions are checked against (data/available.ts), beyond the above. Saves read
  // before version 1 lack all of these, and conditions on them can't be told.
  /** Story states by blueprint id; one that never started isn't listed. */
  etudes?: Map<string, EtudeProgress>;
  /** The party's units by blueprint id (both the current one and the one they joined as). */
  companions?: Map<string, CompanionStatus>;
  chapter?: number;
  /** The area the save was made in. */
  area?: string;
  visitedAreas?: Set<string>;
  /** Ranks of the Rogue Trader's conviction facts, by blueprint id. */
  soulMarks?: Map<string, number>;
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
  MainCharacter?: string;
  m_QuestBook?: { Facts?: { m_Facts?: RawFact[] } };
  m_UnlockableFlags?: { m_UnlockedFlags?: Array<{ Key: string; Value: number }> };
  EtudesSystem?: {
    m_EtudesData?: Array<{ Key?: string; Value?: string }>;
    Facts?: {
      m_Facts?: Array<{ Blueprint?: string; IsActive?: boolean; CompletionInProgress?: boolean }>;
    };
  };
  Chapter?: number;
  CurrentArea?: string;
  VisitedAreas?: string[];
  Achievements?: {
    m_Achievements?: Array<{ Data?: string; IsUnlocked?: boolean; Counter?: number }>;
  };
}

interface RawParty {
  m_EntityData?: Array<{
    UniqueId?: string;
    Blueprint?: string;
    OriginalBlueprint?: string;
    Facts?: { m_Facts?: Array<{ $type?: string; Blueprint?: string; Rank?: number }> };
    Parts?: {
      Container?: Array<{
        $type?: string;
        CustomGender?: string;
        Doll?: { Gender?: string };
        /** A companion's place (UnitPartCompanion) or a unit's life (PartLifeState). */
        State?: string;
      }>;
    };
  }>;
}

const PLACES = new Set<string>(["InParty", "InPartyDetached", "Remote", "ExCompanion"]);
/** Colony contracts are quests too, of a type of their own. */
const QUEST = /\.QuestSystem\.(Quest|Contract),/;
const ETUDE_STATES = new Set<string>(["PreStarted", "Started", "PreCompleted", "Completed"]);

function etudes(system: RawPlayer["EtudesSystem"]): Map<string, EtudeProgress> {
  // A started etude has a fact saying whether it is active (playing) or on its way out.
  const facts = new Map(
    (system?.Facts?.m_Facts ?? []).flatMap((f) => (f.Blueprint ? [[f.Blueprint, f] as const] : [])),
  );
  const out = new Map<string, EtudeProgress>();
  for (const { Key, Value } of system?.m_EtudesData ?? []) {
    if (!Key || !Value || !ETUDE_STATES.has(Value)) continue;
    const fact = Value === "Started" ? facts.get(Key) : undefined;
    out.set(
      Key,
      fact?.CompletionInProgress
        ? "Completing"
        : fact?.IsActive
          ? "Playing"
          : (Value as EtudeProgress),
    );
  }
  return out;
}

function companions(party: RawParty): Map<string, CompanionStatus> {
  const out = new Map<string, CompanionStatus>();
  for (const unit of party.m_EntityData ?? []) {
    const parts = unit.Parts?.Container ?? [];
    const part = (name: string) => parts.find((p) => p.$type?.includes(`.${name},`));
    const place = part("UnitPartCompanion")?.State;
    const life = part("PartLifeState")?.State;
    if (!life) continue;
    const status: CompanionStatus = {
      ...(place && PLACES.has(place) && { place: place as CompanionPlace }),
      dead: life === "Dead",
    };
    for (const id of [unit.Blueprint, unit.OriginalBlueprint]) if (id) out.set(id, status);
  }
  return out;
}

const asGender = (g: string | undefined): Gender | undefined =>
  g === "Male" || g === "Female" ? g : undefined;

interface RawHeader {
  Name?: string;
  PlayerCharacterName?: string;
  PlayerCharacterRank?: number;
  GameTotalTime?: string;
  SystemSaveTime?: string;
  GameId?: string;
}

export async function parseSaveFile(file: File): Promise<SaveState> {
  const entries = await readZipEntries(file, [
    "player.json",
    "party.json",
    "header.json",
    "history",
  ]);
  const playerJson = entries.get("player.json");
  if (!playerJson)
    throw new Error(`${file.name} has no player.json. Is it a Rogue Trader save (.zks)?`);
  const player = JSON.parse(playerJson) as RawPlayer;
  const header = JSON.parse(entries.get("header.json") ?? "{}") as RawHeader;
  const party = JSON.parse(entries.get("party.json") ?? "{}") as RawParty;
  const mainCharacter = party.m_EntityData?.find((u) => u.UniqueId === player.MainCharacter);
  // Pronouns come from the character's description; the body type (Doll) is the fallback.
  const parts = mainCharacter?.Parts?.Container ?? [];
  const gender =
    asGender(parts.find((p) => p.CustomGender)?.CustomGender) ??
    asGender(parts.find((p) => p.Doll?.Gender)?.Doll?.Gender);

  const quests = new Map<string, FactState>();
  const objectives = new Map<string, ObjectiveProgress>();
  // Objectives appear in full inside their quest; m_Facts also lists them again as `$ref` stubs, which lack a Blueprint and are skipped.
  for (const fact of player.m_QuestBook?.Facts?.m_Facts ?? []) {
    if (!fact.Blueprint || !fact.m_State) continue;
    if (QUEST.test(fact.$type ?? "")) quests.set(fact.Blueprint, fact.m_State);
    else
      objectives.set(fact.Blueprint, { state: fact.m_State, startedAt: fact.m_ObjectiveStartTime });
    for (const o of fact.PersistentObjectives ?? []) {
      if (o.Blueprint && o.m_State)
        objectives.set(o.Blueprint, { state: o.m_State, startedAt: o.m_ObjectiveStartTime });
    }
  }

  const dialog = player.m_Dialog ?? {};
  return {
    version: SAVE_VERSION,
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
    rank: header.PlayerCharacterRank,
    gender,
    gameId: header.GameId,
    facts: [...new Set((mainCharacter?.Facts?.m_Facts ?? []).flatMap((f) => f.Blueprint ?? []))],
    etudes: etudes(player.EtudesSystem),
    companions: companions(party),
    chapter: player.Chapter,
    area: player.CurrentArea,
    visitedAreas: new Set(player.VisitedAreas),
    soulMarks: new Map(
      (mainCharacter?.Facts?.m_Facts ?? []).flatMap((f) =>
        f.Blueprint && f.$type?.includes(".SoulMark,") ? [[f.Blueprint, f.Rank ?? 0] as const] : [],
      ),
    ),
  };
}

/** Sets and maps as arrays, for JSON; an optional one stays optional. */
type Plain<T> = T extends Set<infer V> ? V[] : T extends Map<infer K, infer V> ? Array<[K, V]> : T;

/** Whether a save was read before the parser learned something it reads now. */
export const isOutdated = (save: SaveState) => (save.version ?? 0) < SAVE_VERSION;

/**
 * Whether two saves come from different playthroughs. The game gives each new one an id and keeps
 * it through every save and load. One stored before the id was kept can't be told apart.
 */
export const otherPlaythrough = (a: SaveState, b: SaveState) =>
  !!a.gameId && !!b.gameId && a.gameId !== b.gameId;

type Serialized = { [K in keyof SaveState]: Plain<SaveState[K]> };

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
    etudes: s.etudes && [...s.etudes],
    companions: s.companions && [...s.companions],
    visitedAreas: s.visitedAreas && [...s.visitedAreas],
    soulMarks: s.soulMarks && [...s.soulMarks],
  };
  return JSON.stringify(out);
}

export function deserializeSave(json: string): SaveState {
  // Saves stored by earlier versions lack the fields added since.
  const s = JSON.parse(json) as Omit<Serialized, "achievements" | "journal" | "facts"> &
    Partial<Pick<Serialized, "achievements" | "journal" | "facts">>;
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
    facts: s.facts ?? [],
    etudes: s.etudes && new Map(s.etudes),
    companions: s.companions && new Map(s.companions),
    visitedAreas: s.visitedAreas && new Set(s.visitedAreas),
    soulMarks: s.soulMarks && new Map(s.soulMarks),
  };
}
