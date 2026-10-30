// Shape of the generated data in src/generated/. Produced by scripts/extract, consumed by the app.
// Changing a type here should surface compile errors on both sides.

export type Id = string;

/** Game-internal names; the UI shows them as Dogmatic / Iconoclast / Heretic. */
export type SoulDirection = "Faith" | "Hope" | "Corruption";

export interface SoulShift {
  dir: SoulDirection;
  value: number;
}

export type Ref =
  | { type: "quest"; id: Id }
  | { type: "dialog"; id: Id; node?: Id }
  | { type: "flag"; id: Id };

export type EffectKind =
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

export interface Requirement {
  text: string;
  not?: boolean;
  ref?: Ref;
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
  text: string;
  speaker?: string;
  answers: Id[];
  continue: Id[];
  random?: boolean;
  soul?: SoulShift;
  soulReq?: SoulShift;
}

export interface AnswerNode extends NodeBase {
  kind: "answer";
  text: string;
  next: Id[];
  selectReq?: Conditions;
  soul?: SoulShift;
  soulReq?: SoulShift;
  /** Skill tag displayed on the option in-game, e.g. "[Coercion]". */
  checkTag?: string;
  /** How many conditions elsewhere in the game test whether this answer was picked. */
  remembered?: number;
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

export interface DialogData {
  id: Id;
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
  path: string;
  category: string;
  speakers: string[];
  quests: DialogLink[];
  nodeCount: number;
  significant: number;
}

export interface ObjectiveEntry {
  id: Id;
  title: string;
  description: string;
  addendum: boolean;
  hidden: boolean;
}

export interface QuestEntry {
  id: Id;
  title: string;
  description: string;
  completion: string;
  group: string;
  type: string;
  path: string;
  objectives: ObjectiveEntry[];
  dialogs: DialogLink[];
}

export interface QuestGroup {
  id: string;
  name: string;
}

export interface Category {
  id: string;
  name: string;
}

export interface FlagEntry {
  id: Id;
  name: string;
  /** Guessed from the flag's name; the game has no explicit companion link. */
  companion?: string;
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
}
