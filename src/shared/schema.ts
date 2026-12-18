// Shape of the generated data in src/generated/. Produced by scripts/extract, consumed by the app.
// Changing a type here should surface compile errors on both sides.

export type Id = string;

/** Game-internal names; the UI shows them as Dogmatic / Iconoclast / Heretic. */
export type SoulDirection = "Faith" | "Hope" | "Corruption";

export interface SoulShift {
  dir: SoulDirection;
  value: number;
}

/**
 * How a dialog node relates to an achievement:
 * - unlocks / advances: the node itself unlocks it or bumps its counter
 * - leads: the node starts a story event or sets an objective state that unlocks it
 * - affects: the achievement's trigger checks something the node is or changes (a line heard,
 *   a counter, a quest state). Necessary or blocking, but not sufficient on its own.
 */
export type AchievementLink = "unlocks" | "advances" | "leads" | "affects";

/** A line in a conversation, for links back to where something happens. */
export interface NodeLink {
  dialog: Id;
  node: Id;
}

export type ObjectiveChange = "given" | "completed" | "failed";

export type Ref =
  /** `objective`/`set` are present when the ref is about one objective (and changes it). */
  | { type: "quest"; id: Id; objective?: Id; set?: ObjectiveChange }
  | { type: "dialog"; id: Id; node?: Id }
  | { type: "flag"; id: Id }
  | { type: "achievement"; id: Id; link: AchievementLink };

export type EffectKind =
  | "achievement"
  | "soul"
  | "companion"
  | "flag"
  | "quest"
  | "item"
  | "pf"
  | "reputation"
  | "combat"
  | "colony"
  | "dialog"
  | "story"
  | "other";

export interface Effect {
  kind: EffectKind;
  text: string;
  ref?: Ref;
  /** Set when the effect only happens under a condition (a `Conditional` action). */
  when?: string;
}

export type FactStatus = "None" | "Started" | "Completed" | "Failed";

/** The states an `EtudeStatus` condition can ask for; it passes when the etude is in any. */
export type EtudeFlag = "NotStarted" | "Started" | "Playing" | "CompletionInProgress" | "Completed";

/** A number a comparison reads: a constant, or a counter's value. */
export type Operand = number | { flag: Id };

/**
 * What a requirement tests, in a form the app can check against a save (`data/available.ts`).
 * Only kinds a save can answer are encoded; the rest have text alone.
 */
export type Test =
  /** Picked, heard, shown or had before. `local` ones ask about this run of the conversation. */
  | { on: "answer" | "cue" | "list" | "dialog"; id: Id; local?: true }
  | { on: "quest" | "objective"; id: Id; state: FactStatus }
  | { on: "etude"; id: Id; states: EtudeFlag[] }
  /** A counter being set at all, optionally to (or `except`) certain values. */
  | { on: "flag"; id: Id; values?: number[]; except?: true }
  | { on: "range"; id: Id; min: number; max: number }
  | { on: "compare"; op: CompareOp; left: Operand; right: Operand }
  /** A companion with the party in one of the ways named (`with`), alive unless `dead` counts. */
  | { on: "companion"; id: Id; with: CompanionPlace[]; dead?: true }
  | { on: "chapter"; is: number }
  | { on: "area"; id: Id; visited?: true }
  | { on: "gender"; is: "Male" | "Female" }
  /** A feature of the Rogue Trader: homeworld, origin, talents and the like. */
  | { on: "fact"; id: Id }
  | { on: "conviction"; is: SoulDirection }
  | { on: "never" };

/** Where a companion is: in the party, sent away from it for a scene, on the ship, or gone. */
export type CompanionPlace = "InParty" | "InPartyDetached" | "Remote" | "ExCompanion";

export interface Requirement {
  text: string;
  not?: boolean;
  ref?: Ref;
  test?: Test;
}

export interface Conditions {
  op: "and" | "or";
  not?: boolean;
  items: Array<Requirement | Conditions>;
}

interface NodeBase {
  id: Id;
  showOnce?: boolean;
  req?: Conditions;
  fx?: Effect[];
}

export interface CueNode extends NodeBase {
  kind: "cue";
  /**
   * May hold `{nc|first|second}`: two wordings of a passage. The game shows the first when
   * `textIf` holds (a few have no condition in the files).
   */
  text: string;
  speaker?: string;
  answers: Id[];
  continue: Id[];
  random?: boolean;
  soul?: SoulShift;
  soulReq?: SoulShift;
  textIf?: Conditions;
}

export interface AnswerNode extends NodeBase {
  kind: "answer";
  text: string;
  next: Id[];
  /** As on a cue: the condition behind `{nc|first|second}` in `text`. */
  textIf?: Conditions;
  selectReq?: Conditions;
  soul?: SoulShift;
  soulReq?: SoulShift;
  /** Skill tag displayed on the option in-game, e.g. "[Coercion]". */
  checkTag?: string;
  /** How many conditions elsewhere in the game test whether this answer was picked. */
  remembered?: number;
  /** The conversation lines among them; the rest are story events, which have no page. */
  rememberedIn?: NodeLink[];
}

export interface AnswerListNode extends NodeBase {
  kind: "list";
  answers: Id[];
}

export interface SequenceNode extends NodeBase {
  kind: "sequence";
  cues: Id[];
  exit?: Id;
}

export interface ExitNode extends NodeBase {
  kind: "exit";
  answers: Id[];
  continue: Id[];
}

export interface CheckNode extends NodeBase {
  kind: "check";
  skill: string;
  dc: number;
  difficulty: string;
  hidden: boolean;
  success?: Id;
  fail?: Id;
  fxSuccess?: Effect[];
  fxFail?: Effect[];
}

export interface PageNode extends NodeBase {
  kind: "page";
  title?: string;
  cues: Id[];
  answers: Id[];
}

export type DialogNode =
  | CueNode
  | AnswerNode
  | AnswerListNode
  | SequenceNode
  | ExitNode
  | CheckNode
  | PageNode;

export interface DialogBacklink extends NodeLink {
  how: "starts" | "checks";
}

export interface DialogData {
  id: Id;
  /** The blueprint's path in the modding template; only its page shows it. */
  path: string;
  /** Other conversations that start this one or check something that happened in it. */
  referencedBy?: DialogBacklink[];
  entry: Id[];
  req?: Conditions;
  startFx?: Effect[];
  finishFx?: Effect[];
  nodes: Record<Id, DialogNode>;
}

export type QuestRelation = "advances" | "mentions" | "indirect";

export interface DialogLink {
  id: Id;
  rel: QuestRelation;
}

export interface DialogEntry {
  id: Id;
  name: string;
  category: string;
  speakers: string[];
  quests: DialogLink[];
  nodeCount: number;
  significant: number;
}

export interface ObjectiveLink extends NodeLink {
  set: ObjectiveChange;
}

export interface ObjectiveEntry {
  id: Id;
  title: string;
  description: string;
  addendum: boolean;
  hidden: boolean;
  /** For an addendum, the objective of the same quest it's a note under. */
  parent?: Id;
  /** Where it takes place, as the journal's ⌖ line shows it. */
  destination?: string;
  /** Readable file name, only for objectives with neither title nor description. */
  internalName?: string;
}

/**
 * - leads: one of this quest's objective triggers gives, completes or fails the other quest's
 * - follows: the reverse of leads
 * - checks: one of this quest's objective triggers tests the other quest's progress
 * - checkedBy: the reverse of checks
 */
export type QuestLink = "leads" | "follows" | "checks" | "checkedBy";

export type QuestDriverKind =
  | "colony project"
  | "anomaly"
  | "point of interest"
  | "trigger zone"
  | "galaxy map event"
  | "story event";

export interface QuestDriver {
  kind: QuestDriverKind;
  name: string;
}

export interface QuestEntry {
  id: Id;
  title: string;
  /** Where the journal says it was "first documented". */
  place?: string;
  group: string;
  type: string;
  path: string;
  objectives: ObjectiveEntry[];
  /** Achievements its objectives unlock, advance or lead to, or whose triggers check it. */
  achievements?: Array<{ id: Id; link: AchievementLink }>;
  related?: Array<{ id: Id; link: QuestLink }>;
  /** For quests no conversation touches: what in the game data starts or advances them. */
  drivers?: QuestDriver[];
}

/**
 * What only a quest's own page needs, shipped per quest (`quests/<id>.json`) rather than in the
 * index every page loads.
 */
export interface QuestDetails {
  description: string;
  completion: string;
  dialogs: DialogLink[];
  /** Conversation lines that give, complete or fail each objective, by objective id. */
  links: Record<Id, ObjectiveLink[]>;
}

export interface QuestGroup {
  id: string;
  name: string;
}

export interface Category {
  id: string;
  name: string;
}

/** One way the game tests a counter. */
export type FlagCondition =
  /** Whether it's set at all, optionally to (or except) certain values. */
  | { kind: "set"; not?: boolean; values?: number[]; except?: boolean }
  /** Its value within bounds, inclusive; a missing bound is open. Constant comparisons fold in. */
  | { kind: "range"; min?: number; max?: number; not?: boolean }
  /** Compared with another counter's value. */
  | { kind: "versus"; op: CompareOp; flag: Id };

/** A test, with how many conditions in the game files test the counter that way. */
export type FlagTest = FlagCondition & { count: number };

export type CompareOp = "=" | "≠" | ">" | "≥" | "<" | "≤";

/**
 * The in-game encyclopedia's explanations of terms linked from dialogue and quest text, by entry
 * id. Text marks a link as `{g|<id>}label{/g}` (`{d|…}` for decision consequences).
 */
export type Glossary = Record<Id, { title: string; text: string }>;

export interface FlagEntry {
  id: Id;
  name: string;
  /** Companion named in the flag's name; the game has no explicit companion link. */
  companion?: string;
  /** Companion whose conversations are the only ones that change or check it. */
  companionByUse?: string;
  /** Every test of its value in the game files: the values that matter. */
  tests?: FlagTest[];
  /** Achievements whose trigger checks this counter. */
  achievements?: Id[];
}

/**
 * Where each counter is changed or checked, for the counters page only (`flag-links.json`).
 */
export type FlagLinks = Record<Id, { changedIn?: NodeLink[]; checkedIn?: NodeLink[] }>;

/**
 * What a row of the search corpus is, where it isn't a spoken line: these stand in the place of
 * a speaker's index, which is 0 or more.
 */
export const SEARCH_KIND = { option: -1, quest: -2, objective: -3 } as const;

/**
 * Everything the search reads (`search.json`): quest titles and descriptions, their steps, and
 * every line and option with text. Packed flat: 56k objects would triple its size and the time
 * to read it.
 */
export interface SearchCorpus {
  dialogs: Id[];
  /** The quests searched, which are the titled ones. */
  quests: Id[];
  /** Speaker names; the first is "" for lines whose speaker the files don't name. */
  speakers: string[];
  /**
   * Two numbers per row. For a line: its conversation, as an index into `dialogs`, and its
   * speaker, as an index into `speakers` or `SEARCH_KIND.option`. For a quest's or a step's
   * text: the quest, as an index into `quests`, and `SEARCH_KIND.quest` or `.objective`.
   */
  lines: number[];
  /**
   * The rows' ids, 32 characters each, end to end: the node, the step, or the quest. A title
   * and its description are two rows with one id, next to each other.
   */
  nodes: string;
  /**
   * The rows' text, one per row: links as their label, narration marks dropped, both wordings
   * of `{nc|…}` written out. `{name}` and `{mf|…}` stay for the save to fill.
   */
  text: string;
}

export interface AchievementEntry {
  id: Id;
  name: string;
  description: string;
  /** Steam hides the description (and in-app we blur the name) until earned. */
  hidden: boolean;
  /** Events needed for counting achievements (e.g. 500 kills); 0 for one-shot ones. */
  target: number;
  /** DLC display name, e.g. "Void Shadows"; absent for the base game. */
  dlc?: string;
  /** Strongest link per conversation, with the first node that has it. */
  dialogs: Array<{ id: Id; node: Id; link: AchievementLink }>;
  quests: Array<{ id: Id; link: AchievementLink }>;
}

export interface BackgroundEntry {
  kind: "homeworld" | "origin" | "career";
  name: string;
}

export interface AtlasIndex {
  gameVersion: string;
  builtAt: string;
  locale: string;
  groups: QuestGroup[];
  categories: Category[];
  quests: QuestEntry[];
  dialogs: Record<Id, DialogEntry>;
  flags: Record<Id, FlagEntry>;
  /** Area display names, for placing journal events. */
  areas: Record<Id, string>;
  /** Character-creation choices and career paths, keyed by the feature the save lists. */
  backgrounds: Record<Id, BackgroundEntry>;
  /** In Steam's order. */
  achievements: AchievementEntry[];
  /** The fact whose rank is the Rogue Trader's standing in each conviction. */
  convictions: Partial<Record<SoulDirection, Id>>;
}
